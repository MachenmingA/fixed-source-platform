package com.fixedsource.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class AiService {

    private static final Logger log = LoggerFactory.getLogger(AiService.class);
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final JevService jevService;
    private List<Reg> regulations = List.of();

    public AiService(JdbcTemplate jdbc, ObjectMapper objectMapper, JevService jevService) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.jevService = jevService;
    }

    private record Reg(String id, String law, String clause, String title, String effectiveDate, String text,
                       List<String> ruleCodes, List<String> pollutants) {}

    @PostConstruct
    public void loadKnowledge() {
        try (InputStream in = new ClassPathResource("knowledge/regulations.json").getInputStream()) {
            JsonNode root = objectMapper.readTree(in);
            List<Reg> list = new ArrayList<>();
            for (JsonNode n : root) {
                List<String> rules = new ArrayList<>();
                n.path("ruleCodes").forEach(x -> rules.add(x.asText()));
                List<String> pollutants = new ArrayList<>();
                n.path("pollutants").forEach(x -> pollutants.add(x.asText()));
                list.add(new Reg(n.path("id").asText(), n.path("law").asText(), n.path("clause").asText(),
                        n.path("title").asText(), n.path("effectiveDate").asText(), n.path("text").asText(),
                        rules, pollutants));
            }
            regulations = list;
            log.info("Loaded {} regulation snippets for mock RAG", regulations.size());
        } catch (Exception e) {
            log.error("Failed to load regulations", e);
        }
    }

    public int assessNewClues(LocalDate date) {
        return assessNewClues(date, null);
    }

    public int assessNewClues(LocalDate date, String engine) {
        List<Long> ids = jdbc.queryForList("""
                SELECT id FROM clue WHERE start_time >= ? AND start_time < ? AND ai_status='NONE'
                ORDER BY id
                """, Long.class, Timestamp.valueOf(date.atStartOfDay()), Timestamp.valueOf(date.plusDays(1).atStartOfDay()));
        int done = 0;
        for (Long id : ids) {
            try {
                assessClue(id, engine);
                done++;
            } catch (Exception e) {
                log.warn("AI assessment failed for clue {}: {}", id, e.getMessage());
            }
        }
        return done;
    }

    public Map<String, Object> assessClue(long clueId) {
        return assessClue(clueId, null);
    }

    public Map<String, Object> assessClue(long clueId, String engine) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT c.*, e.name AS enterpriseName, p.point_name AS pointName, p.outlet_name AS outletName,
                       po.name AS pollutantName, po.unit AS unit, po.limit_value AS limitValue,
                       po.standard_ref AS standardRef
                FROM clue c
                LEFT JOIN enterprise e ON e.id=c.enterprise_id
                LEFT JOIN monitor_point p ON p.id=c.point_id
                LEFT JOIN pollutant po ON po.code=c.pollutant_code
                WHERE c.id=?
                """, clueId);
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("线索不存在");
        }
        Map<String, Object> c = rows.get(0);
        String ruleCode = String.valueOf(c.get("RULE_CODE"));
        Map<String, Object> rule = ruleMeta(ruleCode);
        String ruleName = text(rule.get("name")).isBlank() ? String.valueOf(c.get("RULE_NAME")) : text(rule.get("name"));
        String pollutant = String.valueOf(c.get("POLLUTANT_CODE"));
        String pollutantName = String.valueOf(c.get("POLLUTANTNAME"));
        String enterpriseName = String.valueOf(c.get("ENTERPRISENAME"));
        String pointName = String.valueOf(c.get("POINTNAME"));
        double trigger = c.get("TRIGGER_VALUE") == null ? 0 : ((Number) c.get("TRIGGER_VALUE")).doubleValue();
        double threshold = c.get("THRESHOLD_VALUE") == null ? 0 : ((Number) c.get("THRESHOLD_VALUE")).doubleValue();
        Timestamp startTs = (Timestamp) c.get("START_TIME");
        Timestamp endTs = (Timestamp) c.get("END_TIME");
        LocalDateTime start = startTs.toLocalDateTime();
        LocalDateTime end = endTs.toLocalDateTime();

        List<String> evidenceValues = new ArrayList<>();
        try {
            String evidenceJson = c.get("EVIDENCE_JSON") == null ? "{}" : String.valueOf(c.get("EVIDENCE_JSON"));
            Map<String, Object> evidence = objectMapper.readValue(evidenceJson, new TypeReference<>() {});
            Object values = evidence.get("values");
            if (values instanceof List<?> list) {
                for (Object o : list) evidenceValues.add(String.valueOf(o));
            }
        } catch (Exception ignored) {
        }

        int completeness = 80;
        try {
            Map<String, Object> cred = objectMapper.readValue(String.valueOf(c.get("CREDIBILITY_JSON")),
                    new TypeReference<>() {});
            if (cred.get("dataCompleteness") instanceof Number n) completeness = n.intValue();
        } catch (Exception ignored) {
        }

        List<Reg> candidates = regulations.stream()
                .filter(r -> r.ruleCodes().contains(ruleCode) && r.pollutants().contains(pollutant))
                .collect(Collectors.toList());
        List<Reg> matches = selectCitations(candidates);
        boolean refusal = matches.isEmpty();
        List<Map<String, Object>> citations = new ArrayList<>();
        for (Reg r : matches) {
            Map<String, Object> citation = new LinkedHashMap<>();
            citation.put("id", r.id());
            citation.put("law", r.law());
            citation.put("clause", r.clause());
            citation.put("title", r.title());
            citation.put("effectiveDate", r.effectiveDate());
            citation.put("quote", r.text());
            citations.add(citation);
        }

        String summary = enterpriseName + " · " + pointName + " · " + pollutantName + " " + ruleName;
        Map<String, Object> content = new LinkedHashMap<>();
        content.put("summary", summary);
        content.put("ruleCode", ruleCode);
        content.put("ruleName", ruleName);
        content.put("timeRange", start.format(FMT) + " 至 " + end.format(FMT));
        content.put("triggerValue", trigger);
        content.put("thresholdValue", threshold);
        Map<String, Object> ruleAssessment = buildRuleAssessment(rule, ruleCode, ruleName, trigger, threshold,
                evidenceValues, completeness, refusal);
        content.put("ruleAssessment", ruleAssessment);
        String gaps = String.join("；", evidenceGaps(ruleCode));
        String legalBasis = text(rule.get("legalBasis"));
        if (refusal) {
            content.put("explanation", "按研判规则 " + ruleCode + " " + ruleName + "（"
                    + text(rule.get("thresholdExpr")) + "）判定，线索在 " + start.format(FMT) + " 至 " + end.format(FMT)
                    + " 命中，触发值 " + fmt(trigger) + "，阈值 " + fmt(threshold)
                    + "。当前知识库未检索到与该污染物和规则直接对应的法规条款，不能据此生成确定性结论；"
                    + "仍需补充：" + gaps + "。");
            content.put("suggestions", List.of(
                    "补充该污染物对应的排放标准或技术规范条款",
                    "人工核查自动监测设备校准、运维和工况记录",
                    "必要时开展现场采样比对并留存证据"
            ));
            content.put("uncertainty", "证据不足：未检索到可引用条款，建议人工补充依据后再研判。");
        } else {
            content.put("explanation", "按研判规则 " + ruleCode + " " + ruleName + "（"
                    + text(rule.get("thresholdExpr")) + "）判定，线索在 " + start.format(FMT) + " 至 " + end.format(FMT)
                    + " 命中，触发值 " + fmt(trigger) + "，阈值 " + fmt(threshold)
                    + "。规则依据：" + legalBasis + "。该结果说明规则条件成立，尚需补齐：" + gaps
                    + "；不能仅凭自动监测数据直接认定违法。");
            content.put("suggestions", suggestions(ruleCode));
            content.put("uncertainty", matches.size() < 2
                    ? "当前仅检索到少量依据，建议人工补充同行业标准或地方标准后复核。"
                    : "结论为规则命中，不等于违法认定；需结合排除条件、原始记录和现场核查确认。");
        }
        content.put("evidence", evidenceValues);
        content.put("citations", citations);
        content.put("refusal", refusal);

        String jevState = buildJevState(c, enterpriseName, pointName, pollutant, pollutantName, ruleCode, ruleName,
                trigger, threshold, start, end, evidenceValues, citations);
        jevState = jevState + ruleState(rule);
        List<Map<String, Object>> historyCases = historicalCases(clueId, ruleCode, pollutant, start);
        if (!historyCases.isEmpty()) {
            jevState = jevState + "；历史案例参考：" + historyCases.stream()
                    .map(item -> String.valueOf(item.get("summary")))
                    .collect(Collectors.joining("；"));
        }
        Map<String, Object> jev = jevService.assess(jevState, engine);
        if (!historyCases.isEmpty()) jev.put("historyCases", historyCases);
        content.put("jev", jev);

        double confidence = refusal ? 0.18 : Math.min(0.88, 0.58 + 0.08 * citations.size());
        try {
            String contentJson = objectMapper.writeValueAsString(content);
            String citationsJson = objectMapper.writeValueAsString(citations);
            jdbc.update("""
                    INSERT INTO ai_assessment(clue_id,model,prompt_version,content_json,citations_json,confidence,refusal)
                    VALUES (?,?,?,?,?,?,?)
                    """, clueId, "mock-rag-v1", "p1.0", contentJson, citationsJson, confidence, refusal);
            Integer current = jdbc.queryForObject("SELECT credibility FROM clue WHERE id=?", Integer.class, clueId);
            int credibility = current == null ? 60 : current;
            if (!"DONE".equals(text(c.get("AI_STATUS")))) {
                credibility = Math.max(0, Math.min(100, credibility + (refusal ? -12 : 8)));
            }
            String credibilityJson = "{}";
            try {
                Object raw = c.get("CREDIBILITY_JSON");
                Map<String, Object> cred = raw == null ? new LinkedHashMap<>()
                        : objectMapper.readValue(String.valueOf(raw), new TypeReference<>() {});
                cred.put("aiCitationCoverage", refusal ? 0 : 100);
                cred.put("credibilityAfterAi", credibility);
                if (jev.get("risk") instanceof Map<?, ?> risk && risk.get("probability") instanceof Number p) {
                    cred.put("jevRiskProbability", p.doubleValue());
                }
                if (jev.get("routing") != null) cred.put("jevRouting", jev.get("routing"));
                credibilityJson = objectMapper.writeValueAsString(cred);
            } catch (Exception ignored) {
            }
            jdbc.update("UPDATE clue SET ai_status='DONE', credibility=?, credibility_json=? WHERE id=?",
                    credibility, credibilityJson, clueId);
            content.put("confidence", confidence);
            content.put("model", "mock-rag-v1");
            content.put("promptVersion", "p1.0");
            content.put("credibility", credibility);
            return content;
        } catch (Exception e) {
            throw new IllegalStateException("保存 AI 研判失败: " + e.getMessage(), e);
        }
    }

    public Map<String, Object> latestForClue(long clueId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, model, prompt_version AS promptVersion, content_json AS contentJson,
                       citations_json AS citationsJson, confidence, refusal,
                       FORMATDATETIME(created_at,'yyyy-MM-dd HH:mm:ss') AS createdAt
                FROM ai_assessment WHERE clue_id=? ORDER BY id DESC LIMIT 1
                """, clueId);
        if (rows.isEmpty()) return null;
        Map<String, Object> row = rows.get(0);
        Map<String, Object> result = new LinkedHashMap<>(row);
        try {
            result.put("content", objectMapper.readValue(String.valueOf(row.get("contentJson")), new TypeReference<>() {}));
            result.put("citations", objectMapper.readValue(String.valueOf(row.get("citationsJson")), new TypeReference<>() {}));
        } catch (Exception ignored) {
        }
        result.remove("contentJson");
        result.remove("citationsJson");
        return result;
    }

    private List<Map<String, Object>> historicalCases(long clueId, String ruleCode, String pollutantCode,
                                                      LocalDateTime before) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT c.id, c.rule_name AS ruleName, c.status, c.trigger_value AS triggerValue,
                       c.threshold_value AS thresholdValue,
                       FORMATDATETIME(c.start_time,'yyyy-MM-dd') AS startDate,
                       e.name AS enterpriseName, e.industry, e.region,
                       (SELECT f.result FROM task_feedback f
                          JOIN inspection_task t ON t.id=f.task_id
                          WHERE t.clue_id=c.id ORDER BY f.id DESC LIMIT 1) AS feedbackResult
                FROM clue c
                JOIN enterprise e ON e.id=c.enterprise_id
                WHERE c.id<>? AND c.rule_code=? AND c.pollutant_code=?
                  AND c.start_time < ?
                  AND c.status IN ('REVOKED','CONFIRMED','DISPATCHED','IN_PROGRESS','FEEDBACK','CLOSED')
                ORDER BY c.start_time DESC
                LIMIT 3
                """, clueId, ruleCode, pollutantCode, Timestamp.valueOf(before));
        List<Map<String, Object>> cases = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String status = String.valueOf(row.get("status"));
            String feedback = row.get("feedbackResult") == null ? "" : String.valueOf(row.get("feedbackResult"));
            String outcome = "REVOKED".equals(status) ? "人工撤销"
                    : feedback.contains("不属实") ? "现场反馈不属实"
                    : feedback.contains("部分属实") ? "现场反馈部分属实"
                    : "人工确认线索成立";
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.get("id"));
            item.put("status", status);
            item.put("outcome", outcome);
            item.put("feedbackResult", feedback);
            item.put("summary", row.get("startDate") + " · " + row.get("enterpriseName") + " · "
                    + pollName(pollutantCode) + " " + row.get("ruleName")
                    + " · 触发 " + fmt(num(row.get("triggerValue"))) + "，阈值 " + fmt(num(row.get("thresholdValue")))
                    + " · " + outcome);
            cases.add(item);
        }
        return cases;
    }

    private String pollName(String code) {
        return switch (code) {
            case "SO2" -> "二氧化硫";
            case "NOX" -> "氮氧化物";
            case "PM" -> "颗粒物";
            case "COD" -> "化学需氧量";
            case "NH3N" -> "氨氮";
            case "VOC" -> "挥发性有机物";
            default -> code;
        };
    }

    private double num(Object value) {
        return value instanceof Number number ? number.doubleValue() : 0;
    }

    private String buildJevState(Map<String, Object> c, String enterpriseName, String pointName, String pollutant,
                                 String pollutantName, String ruleCode, String ruleName, double trigger,
                                 double threshold, LocalDateTime start, LocalDateTime end,
                                 List<String> evidenceValues, List<Map<String, Object>> citations) {
        String unit = text(c.get("UNIT"));
        StringBuilder sb = new StringBuilder();
        sb.append("企业：").append(text(enterpriseName)).append("；监测点：").append(text(pointName));
        String outlet = text(c.get("OUTLETNAME"));
        if (!outlet.isEmpty()) sb.append("（排口 ").append(outlet).append("）");
        sb.append("；污染物：").append(text(pollutantName)).append("（").append(text(pollutant)).append("）");
        sb.append("；规则：").append(text(ruleCode)).append(" ").append(text(ruleName));
        sb.append("；时段：").append(start.format(FMT)).append(" 至 ").append(end.format(FMT));
        sb.append("；触发值 ").append(fmt(trigger)).append(unit).append("，阈值 ").append(fmt(threshold)).append(unit);
        Object limit = c.get("LIMIT_VALUE");
        if (limit instanceof Number n) sb.append("，标准限值 ").append(fmt(n.doubleValue())).append(unit);
        String standard = text(c.get("STANDARD_REF"));
        if (!standard.isEmpty()) sb.append("，标准 ").append(standard);
        if (!evidenceValues.isEmpty()) sb.append("；证据：").append(String.join("，", evidenceValues));
        if (!citations.isEmpty()) {
            sb.append("；已检索法规：");
            sb.append(citations.stream()
                    .map(x -> text(x.get("law")) + " " + text(x.get("clause")))
                    .collect(Collectors.joining("、")));
        }
        sb.append("。");
        return sb.toString();
    }

    private String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private Map<String, Object> ruleMeta(String ruleCode) {
        try {
            return jdbc.queryForMap("""
                    SELECT rule_code AS ruleCode, name, category, risk_type AS riskType, auto_judge AS autoJudge,
                           threshold_expr AS thresholdExpr, legal_basis AS legalBasis, standard_ref AS standardRef,
                           evidence_required AS evidenceRequired, exclusion_conditions AS exclusionConditions,
                           disposition, severity_default AS severityDefault, confidence_base AS confidenceBase,
                           data_deps AS dataDeps
                    FROM rule_config WHERE rule_code=?
                    """, ruleCode);
        } catch (Exception e) {
            return new LinkedHashMap<>();
        }
    }

    private List<Reg> selectCitations(List<Reg> candidates) {
        List<Reg> selected = new ArrayList<>();
        for (Reg r : candidates) {
            if (isStandard(r.law()) && selected.size() < 1) selected.add(r);
        }
        for (Reg r : candidates) {
            if (!isStandard(r.law()) && !selected.contains(r) && selected.size() < 3) selected.add(r);
        }
        for (Reg r : candidates) {
            if (!selected.contains(r) && selected.size() < 3) selected.add(r);
        }
        return selected;
    }

    private boolean isStandard(String law) {
        String value = law == null ? "" : law.trim();
        return value.startsWith("HJ") || value.startsWith("GB") || value.startsWith("DB") || value.contains("标准");
    }

    private Map<String, Object> buildRuleAssessment(Map<String, Object> rule, String ruleCode, String ruleName,
                                                    double trigger, double threshold, List<String> evidenceValues,
                                                    int completeness, boolean refusal) {
        Map<String, Object> ra = new LinkedHashMap<>();
        ra.put("ruleCode", ruleCode);
        ra.put("ruleName", ruleName);
        ra.put("riskType", text(rule.get("riskType")));
        ra.put("autoJudge", Boolean.TRUE.equals(rule.get("autoJudge")));
        ra.put("triggerCondition", text(rule.get("thresholdExpr")));
        ra.put("triggerMatched", true);
        ra.put("legalBasis", text(rule.get("legalBasis")));
        ra.put("standardRef", text(rule.get("standardRef")));
        ra.put("evidenceRequired", split(rule.get("evidenceRequired")));
        ra.put("evidencePresent", evidencePresent(ruleCode, trigger, threshold, evidenceValues, completeness));
        ra.put("evidenceGaps", evidenceGaps(ruleCode));
        ra.put("exclusionConditions", split(rule.get("exclusionConditions")));
        ra.put("exclusionCheck", "线索层面未发现已标记无效的排除情形；仍需调取原始标记、运维和工况记录核实。");
        ra.put("conclusion", refusal ? "EVIDENCE_INSUFFICIENT" : "RULE_HIT_PENDING_VERIFICATION");
        ra.put("conclusionLabel", refusal ? "证据不足，暂不定性" : "规则命中，待现场核查");
        ra.put("suggestedDisposition", text(rule.get("disposition")));
        ra.put("severityDefault", text(rule.get("severityDefault")));
        ra.put("confidenceBase", rule.get("confidenceBase"));
        ra.put("dataDeps", text(rule.get("dataDeps")));
        return ra;
    }

    private List<String> evidencePresent(String ruleCode, double trigger, double threshold,
                                         List<String> evidenceValues, int completeness) {
        List<String> items = new ArrayList<>();
        items.add("触发值 " + fmt(trigger) + "，阈值 " + fmt(threshold));
        if (!evidenceValues.isEmpty()) items.add("证据快照 " + evidenceValues.size() + " 条");
        items.add("数据完整度 " + completeness + "%");
        switch (ruleCode) {
            case "R001" -> items.add("连续超标时段");
            case "R002" -> items.add("缺失小时清单");
            case "R003" -> items.add("恒值区间与持续时长");
            case "R004" -> items.add("突变前后值与变化率");
            case "R005" -> items.add("状态与实测值矛盾");
            case "R007" -> items.add("超标前后值与降幅");
            case "R008" -> items.add("零值/负值与同步流量");
            case "R009" -> items.add("连续卡边时段与波动率");
            default -> { }
        }
        return items;
    }

    private List<String> evidenceGaps(String ruleCode) {
        return switch (ruleCode) {
            case "R001" -> List.of("治理设施运行记录", "现场执法监测或手工比对结果", "企业端标记原始记录");
            case "R002" -> List.of("数采仪和传输链路日志", "停运或检修报备", "补遗凭证");
            case "R003" -> List.of("校准和比对记录", "传感器参数日志", "生产工况台账");
            case "R004" -> List.of("分钟数据或原始报文", "治理设施启停记录", "校准维修记录");
            case "R005" -> List.of("企业端标记记录", "生产台账", "视频监控");
            case "R007" -> List.of("DCS和阀门动作记录", "治理设施运行记录", "视频监控");
            case "R008" -> List.of("检出限和零点校准记录", "现场比对结果", "采样系统检查记录");
            case "R009" -> List.of("治理设施参数和加药记录", "历史分布", "质控比对结果");
            default -> List.of("现场核查记录", "原始监测记录", "运维台账");
        };
    }

    private List<String> split(Object value) {
        String text = text(value);
        if (text.isBlank()) return List.of();
        return java.util.Arrays.stream(text.split("；"))
                .map(String::trim)
                .filter(item -> !item.isBlank())
                .toList();
    }

    private String ruleState(Map<String, Object> rule) {
        return "；研判规则：" + text(rule.get("thresholdExpr"))
                + "；法规依据：" + text(rule.get("legalBasis"))
                + "；证据要求：" + text(rule.get("evidenceRequired"))
                + "；排除条件：" + text(rule.get("exclusionConditions"))
                + "；建议处置：" + text(rule.get("disposition"));
    }

    private List<String> suggestions(String ruleCode) {
        return switch (ruleCode) {
            case "R001" -> List.of(
                    "核查异常时段生产负荷、治理设施运行记录和自动监测校准记录",
                    "复核监测设备量程、采样管路和比对试验结果",
                    "必要时开展现场采样比对，固定超标证据");
            case "R002" -> List.of(
                    "核查数采仪、传输链路和设备运行状态，确认缺失原因",
                    "调取缺失时段生产记录、运维记录和补录凭证",
                    "检查停运、故障标记是否与实际一致");
            case "R003" -> List.of(
                    "核查传感器状态、量程设置、校准和运维记录",
                    "比对企业历史数据、工况和治理设施运行情况",
                    "排查数据造假、设备故障或参数被固定的可能");
            case "R004" -> List.of(
                    "核查突变前后生产工况、治理设施启停和仪表状态",
                    "复核自动监测设备校准、比对和故障记录",
                    "必要时调取原始报文和现场照片核对");
            case "R005" -> List.of(
                    "核实生产设施、治理设施和监测设备的实际运行状态",
                    "检查停运、故障、校准标记是否与台账一致",
                    "对矛盾时段开展现场核查并留存影像证据");
            case "R007" -> List.of(
                    "调取超标前后 DCS、阀门动作和治理设施运行记录",
                    "核查是否存在旁路、稀释、临时停产或人为干预",
                    "比对视频、用电和运维记录，固定电子证据");
            case "R008" -> List.of(
                    "核查仪表零点、量程、采样系统和校准记录",
                    "确认同步流量和生产状态，排除停运或低浓度情形",
                    "必要时开展现场比对并保存原始记录");
            case "R009" -> List.of(
                    "核查治理设施调控逻辑、加药和喷淋记录",
                    "调取参数修改日志，排除人为卡边控制",
                    "结合历史分布和质控比对，不能仅凭卡边认定违法");
            default -> List.of("核查监测数据有效性", "核实现场工况和治理设施运行情况");
        };
    }

    private String fmt(double v) {
        return String.format("%.2f", v);
    }
}
