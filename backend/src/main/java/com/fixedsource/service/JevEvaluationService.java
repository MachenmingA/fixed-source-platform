package com.fixedsource.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 用人工确认/撤销和现场反馈结果，评估 JEV 概率的一致率、校准分箱和阈值收益。
 * 这里不改模型权重，只统计并可应用更合适的自动/复核阈值。
 */
@Service
public class JevEvaluationService {

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final JevSettings settings;

    public JevEvaluationService(JdbcTemplate jdbc, ObjectMapper objectMapper, JevSettings settings) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.settings = settings;
    }

    public Map<String, Object> evaluate() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT c.id, c.rule_code AS ruleCode, c.pollutant_code AS pollutantCode, c.status,
                       a.content_json AS contentJson,
                       (SELECT f.result FROM task_feedback f
                          JOIN inspection_task t ON t.id=f.task_id
                          WHERE t.clue_id=c.id ORDER BY f.id DESC LIMIT 1) AS feedbackResult
                FROM clue c
                JOIN ai_assessment a ON a.id=(SELECT MAX(a2.id) FROM ai_assessment a2 WHERE a2.clue_id=c.id)
                WHERE c.status IN ('REVOKED','CONFIRMED','DISPATCHED','IN_PROGRESS','FEEDBACK','CLOSED')
                ORDER BY c.start_time DESC
                """);
        List<double[]> samples = new ArrayList<>();
        List<Map<String, Object>> sampleRows = new ArrayList<>();
        int positives = 0;
        int negatives = 0;
        Map<String, Integer> engineCounts = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            Double probability = probability(row.get("contentJson"));
            if (probability == null) continue;
            String engine = engine(row.get("contentJson"));
            engineCounts.merge(engine, 1, Integer::sum);
            String status = String.valueOf(row.get("status"));
            String feedback = row.get("feedbackResult") == null ? "" : String.valueOf(row.get("feedbackResult"));
            boolean positive;
            if (feedback.contains("不属实")) positive = false;
            else if (feedback.contains("属实")) positive = true;
            else positive = !"REVOKED".equals(status);
            samples.add(new double[]{probability, positive ? 1 : 0});
            if (positive) positives++;
            else negatives++;
            if (sampleRows.size() < 20) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("clueId", row.get("id"));
                item.put("ruleCode", row.get("ruleCode"));
                item.put("pollutantCode", row.get("pollutantCode"));
                item.put("status", status);
                item.put("feedbackResult", feedback);
                item.put("probability", probability);
                item.put("label", positive ? "人工认可" : "撤销/不属实");
                sampleRows.add(item);
            }
        }

        int correct = 0;
        for (double[] sample : samples) {
            boolean predicted = sample[0] >= 0.5;
            boolean actual = sample[1] >= 0.5;
            if (predicted == actual) correct++;
        }

        List<Map<String, Object>> bins = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            double from = i / 10.0;
            double to = (i + 1) / 10.0;
            int count = 0;
            int positive = 0;
            for (double[] sample : samples) {
                if (sample[0] >= from && (i == 9 ? sample[0] <= to : sample[0] < to)) {
                    count++;
                    if (sample[1] > 0.5) positive++;
                }
            }
            Map<String, Object> bin = new LinkedHashMap<>();
            bin.put("range", String.format("%.0f%%–%.0f%%", from * 100, to * 100));
            bin.put("count", count);
            bin.put("positive", positive);
            bin.put("rate", count == 0 ? null : Math.round(positive * 1000.0 / count) / 10.0);
            bins.add(bin);
        }

        List<Map<String, Object>> thresholds = new ArrayList<>();
        double recommended = 0.8;
        boolean recommendationFound = false;
        double bestScore = -1;
        for (double t = 0.5; t <= 0.951; t += 0.05) {
            int auto = 0;
            int autoCorrect = 0;
            int autoPositive = 0;
            for (double[] sample : samples) {
                boolean positiveAuto = sample[0] >= t;
                boolean negativeAuto = sample[0] <= 1 - t;
                if (!positiveAuto && !negativeAuto) continue;
                auto++;
                if (positiveAuto) autoPositive++;
                if ((positiveAuto && sample[1] > 0.5) || (negativeAuto && sample[1] < 0.5)) autoCorrect++;
            }
            double coverage = samples.isEmpty() ? 0 : auto * 1.0 / samples.size();
            double precision = auto == 0 ? 0 : autoCorrect * 1.0 / auto;
            double recall = positives == 0 ? 0 : autoPositive * 1.0 / positives;
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("threshold", Math.round(t * 100) / 100.0);
            item.put("coverage", Math.round(coverage * 1000) / 10.0);
            item.put("precision", Math.round(precision * 1000) / 10.0);
            item.put("recall", Math.round(recall * 1000) / 10.0);
            item.put("autoCount", auto);
            thresholds.add(item);
            double score = precision * 0.7 + coverage * 0.3;
            if (auto >= 10 && coverage >= 0.15 && precision >= 0.7 && score > bestScore) {
                bestScore = score;
                recommended = Math.round(t * 100) / 100.0;
                recommendationFound = true;
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("sampleSize", samples.size());
        result.put("positives", positives);
        result.put("negatives", negatives);
        result.put("accuracy", samples.isEmpty() ? null : Math.round(correct * 1000.0 / samples.size()) / 10.0);
        result.put("activeThreshold", settings.threshold());
        result.put("recommendedThreshold", recommendationFound ? recommended : null);
        result.put("recommendationWarning", recommendationFound ? null
                : "当前自动处置准确率不足 70%，不建议放开自动流转；建议全部人工复核，先积累更多 LLM 研判样本。");
        result.put("bins", bins);
        result.put("thresholds", thresholds);
        result.put("samples", sampleRows);
        result.put("engines", engineCounts);
        result.put("note", "标签口径：人工确认/现场属实视为认可，撤销或现场不属实视为否定；仅统计有 JEV 概率的研判记录。");
        return result;
    }

    private String engine(Object contentJson) {
        if (contentJson == null) return "unknown";
        try {
            Map<String, Object> content = objectMapper.readValue(String.valueOf(contentJson), new TypeReference<>() {});
            Object jev = content.get("jev");
            if (!(jev instanceof Map<?, ?> jevMap)) return "unknown";
            Object engine = jevMap.get("engine");
            return engine == null ? "unknown" : String.valueOf(engine);
        } catch (Exception e) {
            return "unknown";
        }
    }

    private Double probability(Object contentJson) {
        if (contentJson == null) return null;
        try {
            Map<String, Object> content = objectMapper.readValue(String.valueOf(contentJson), new TypeReference<>() {});
            Object jev = content.get("jev");
            if (!(jev instanceof Map<?, ?> jevMap)) return null;
            Object risk = jevMap.get("risk");
            if (!(risk instanceof Map<?, ?> riskMap)) return null;
            Object probability = riskMap.get("probability");
            return probability instanceof Number number ? number.doubleValue() : null;
        } catch (Exception e) {
            return null;
        }
    }
}
