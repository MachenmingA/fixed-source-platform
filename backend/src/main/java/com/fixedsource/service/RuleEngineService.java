package com.fixedsource.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class RuleEngineService {

    private static final DateTimeFormatter HM = DateTimeFormatter.ofPattern("HH:mm");
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public RuleEngineService(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    private record Rec(LocalDateTime time, double value, String status, double flow) {}
    private record ClueDraft(String ruleCode, String ruleName, String severity, LocalDateTime start, LocalDateTime end,
                             double trigger, double threshold, List<String> evidence, String summary) {}

    public int runForDate(LocalDate date, String batchNo) {
        Set<String> enabled = new HashSet<>(jdbc.queryForList(
                "SELECT rule_code FROM rule_config WHERE enabled=TRUE", String.class));
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT point_id AS pointId, pollutant_code AS pollutantCode, monitor_time AS monitorTime,
                       measured_value AS measuredValue, data_status AS dataStatus, flow_value AS flowValue
                FROM monitoring_record WHERE monitor_time >= ? AND monitor_time < ?
                ORDER BY point_id, pollutant_code, monitor_time
                """, Timestamp.valueOf(date.atStartOfDay()), Timestamp.valueOf(date.plusDays(1).atStartOfDay()));
        Map<String, List<Rec>> grouped = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            String key = row.get("pointId") + "|" + row.get("pollutantCode");
            Timestamp ts = (Timestamp) row.get("monitorTime");
            grouped.computeIfAbsent(key, k -> new ArrayList<>())
                    .add(new Rec(ts.toLocalDateTime(), ((Number) row.get("measuredValue")).doubleValue(),
                            String.valueOf(row.get("dataStatus")),
                            row.get("flowValue") == null ? 0 : ((Number) row.get("flowValue")).doubleValue()));
        }
        int before = countClues();
        for (MockSourceService.PointDef point : MockSourceService.POINTS) {
            for (String pollutantCode : point.pollutants()) {
                List<Rec> recs = grouped.getOrDefault(point.id() + "|" + pollutantCode, List.of());
                runRules(point, pollutantCode, date, recs, enabled, batchNo);
            }
        }
        return countClues() - before;
    }

    public int runForDateRange(LocalDate start, LocalDate end, String batchNo) {
        int count = 0;
        LocalDate d = start;
        while (!d.isAfter(end)) {
            count += runForDate(d, batchNo);
            d = d.plusDays(1);
        }
        return count;
    }

    private void runRules(MockSourceService.PointDef point, String pollutantCode, LocalDate date,
                          List<Rec> recs, Set<String> enabled, String batchNo) {
        MockSourceService.PollutantDef pollutant = MockSourceService.pollutant(pollutantCode);
        if (pollutant == null) return;
        double limit = pollutant.limit();
        int completeness = Math.min(100, recs.size() * 100 / 24);

        if (enabled.contains("R001")) {
            int i = 0;
            while (i < recs.size()) {
                Rec r = recs.get(i);
                if (r.value() > limit) {
                    int j = i;
                    double max = r.value();
                    List<String> evidence = new ArrayList<>();
                    while (j < recs.size() && recs.get(j).value() > limit
                            && (j == i || Duration.between(recs.get(j - 1).time(), recs.get(j).time()).toMinutes() <= 60)) {
                        max = Math.max(max, recs.get(j).value());
                        if (evidence.size() < 10) {
                            evidence.add(recs.get(j).time().format(HM) + " 实测 " + fmt(recs.get(j).value()) + "，限值 " + fmt(limit));
                        }
                        j++;
                    }
                    LocalDateTime end = recs.get(j - 1).time();
                    String severity = max >= limit * 1.3 ? "HIGH" : "MEDIUM";
                    saveClue(point, pollutantCode, date, completeness,
                            new ClueDraft("R001", "浓度超限", severity, r.time(), end, max, limit, evidence,
                                    pollutant.name() + " 浓度超限"), batchNo);
                    i = j;
                } else {
                    i++;
                }
            }
        }

        if (enabled.contains("R002") && recs.size() < 22) {
            Set<Integer> present = new HashSet<>();
            for (Rec r : recs) present.add(r.time().getHour());
            List<Integer> missingHours = new ArrayList<>();
            for (int h = 0; h < 24; h++) if (!present.contains(h)) missingHours.add(h);
            if (missingHours.size() >= 3) {
                List<String> evidence = new ArrayList<>();
                evidence.add("应到 24 条，实到 " + recs.size() + " 条，缺失 " + missingHours.size() + " 小时");
                for (int h : missingHours.subList(0, Math.min(12, missingHours.size()))) {
                    evidence.add(String.format("%02d:00 无有效数据", h));
                }
                LocalDateTime start = date.atTime(missingHours.get(0), 0);
                LocalDateTime end = date.atTime(missingHours.get(missingHours.size() - 1), 0);
                String severity = missingHours.size() >= 6 ? "MEDIUM" : "LOW";
                saveClue(point, pollutantCode, date, completeness,
                        new ClueDraft("R002", "数据缺失", severity, start, end, missingHours.size(), 3, evidence,
                                pollutant.name() + " 数据缺失 " + missingHours.size() + " 小时"), batchNo);
            }
        }

        if (enabled.contains("R003")) {
            int i = 0;
            while (i < recs.size()) {
                long key = Math.round(recs.get(i).value() * 100);
                if (key == 0) { i++; continue; }
                int j = i;
                while (j + 1 < recs.size() && Math.round(recs.get(j + 1).value() * 100) == key
                        && Duration.between(recs.get(j).time(), recs.get(j + 1).time()).toMinutes() <= 60) {
                    j++;
                }
                if (j - i + 1 >= 6) {
                    List<String> evidence = new ArrayList<>();
                    evidence.add(recs.get(i).time().format(HM) + " 至 " + recs.get(j).time().format(HM)
                            + " 连续 " + (j - i + 1) + " 小时保持 " + fmt(recs.get(i).value()));
                    saveClue(point, pollutantCode, date, completeness,
                            new ClueDraft("R003", "连续恒值", "MEDIUM", recs.get(i).time(), recs.get(j).time(),
                                    recs.get(i).value(), 6, evidence, pollutant.name() + " 连续恒值"), batchNo);
                }
                i = j + 1;
            }
        }

        if (enabled.contains("R004")) {
            boolean[] constantIndex = new boolean[recs.size()];
            int ci = 0;
            while (ci < recs.size()) {
                long key = Math.round(recs.get(ci).value() * 100);
                if (key == 0) { ci++; continue; }
                int cj = ci;
                while (cj + 1 < recs.size() && Math.round(recs.get(cj + 1).value() * 100) == key
                        && Duration.between(recs.get(cj).time(), recs.get(cj + 1).time()).toMinutes() <= 60) {
                    cj++;
                }
                if (cj - ci + 1 >= 6) {
                    for (int k = ci; k <= cj; k++) constantIndex[k] = true;
                }
                ci = cj + 1;
            }
            boolean[] edgeIndex = new boolean[recs.size()];
            int ei = 0;
            while (ei < recs.size()) {
                if (isEdge(recs.get(ei), limit)) {
                    int ej = ei;
                    while (ej + 1 < recs.size() && isEdge(recs.get(ej + 1), limit)
                            && Duration.between(recs.get(ej).time(), recs.get(ej + 1).time()).toMinutes() <= 60) {
                        ej++;
                    }
                    if (ej - ei + 1 >= 3) {
                        for (int k = ei; k <= ej; k++) edgeIndex[k] = true;
                    }
                    ei = ej + 1;
                } else {
                    ei++;
                }
            }
            Set<String> badStatus = Set.of("FAULT", "STOP", "CALIBRATION", "MAINTENANCE");
            for (int i = 1; i < recs.size(); i++) {
                Rec previous = recs.get(i - 1);
                Rec current = recs.get(i);
                if (Duration.between(previous.time(), current.time()).toMinutes() > 60) continue;
                if (previous.value() <= 0 || current.value() <= 0) continue;
                boolean related = constantIndex[i - 1] || constantIndex[i]
                        || edgeIndex[i - 1] || edgeIndex[i]
                        || previous.value() > limit || current.value() > limit
                        || (badStatus.contains(previous.status()) && previous.value() > 0)
                        || (badStatus.contains(current.status()) && current.value() > 0);
                if (related) continue;
                double prev = previous.value();
                double curr = current.value();
                double change = (curr - prev) / prev * 100;
                if (Math.abs(change) >= 100) {
                    List<String> evidence = new ArrayList<>();
                    evidence.add(previous.time().format(HM) + " 值 " + fmt(prev));
                    evidence.add(current.time().format(HM) + " 值 " + fmt(curr) + "，变化 " + fmt(change) + "%");
                    saveClue(point, pollutantCode, date, completeness,
                            new ClueDraft("R004", "异常突变", "MEDIUM", previous.time(), current.time(),
                                    Math.abs(change), 100, evidence, pollutant.name() + " 异常突变 " + fmt(change) + "%"), batchNo);
                }
            }
        }

        if (enabled.contains("R005")) {
            Set<String> badStatus = Set.of("FAULT", "STOP", "CALIBRATION", "MAINTENANCE");
            int i = 0;
            while (i < recs.size()) {
                Rec r = recs.get(i);
                if (badStatus.contains(r.status()) && r.value() > 0) {
                    int j = i;
                    double max = r.value();
                    List<String> evidence = new ArrayList<>();
                    while (j < recs.size() && recs.get(j).status().equals(r.status()) && recs.get(j).value() > 0
                            && (j == i || Duration.between(recs.get(j - 1).time(), recs.get(j).time()).toMinutes() <= 60)) {
                        max = Math.max(max, recs.get(j).value());
                        if (evidence.size() < 8) {
                            evidence.add(recs.get(j).time().format(HM) + " 状态 " + recs.get(j).status()
                                    + "，实测 " + fmt(recs.get(j).value()));
                        }
                        j++;
                    }
                    saveClue(point, pollutantCode, date, completeness,
                            new ClueDraft("R005", "状态不一致", "HIGH", r.time(), recs.get(j - 1).time(), max, 0,
                                    evidence, pollutant.name() + " 状态与排放矛盾"), batchNo);
                    i = j;
                } else {
                    i++;
                }
            }
        }

        if (enabled.contains("R007")) {
            Set<String> badStatus = Set.of("FAULT", "STOP", "CALIBRATION", "MAINTENANCE");
            for (int i = 1; i < recs.size(); i++) {
                Rec previous = recs.get(i - 1);
                Rec current = recs.get(i);
                if (Duration.between(previous.time(), current.time()).toMinutes() > 60) continue;
                if (badStatus.contains(previous.status()) || badStatus.contains(current.status())) continue;
                if (previous.value() <= limit) continue;
                if (current.value() > limit * 0.7) continue;
                double drop = (previous.value() - current.value()) / previous.value() * 100;
                if (drop < 50) continue;
                List<String> evidence = new ArrayList<>();
                evidence.add(previous.time().format(HM) + " 实测 " + fmt(previous.value()) + "，超限值 " + fmt(limit));
                evidence.add(current.time().format(HM) + " 降至 " + fmt(current.value()) + "，降幅 " + fmt(drop) + "%");
                saveClue(point, pollutantCode, date, completeness,
                        new ClueDraft("R007", "超标后骤降", "MEDIUM", current.time(), current.time(),
                                drop, 50, evidence, pollutant.name() + " 超标后骤降 " + fmt(drop) + "%"), batchNo);
            }
        }

        if (enabled.contains("R008")) {
            int i = 0;
            while (i < recs.size()) {
                Rec r = recs.get(i);
                if (r.value() <= 0 && "NORMAL".equals(r.status()) && r.flow() > 0) {
                    int j = i;
                    List<String> evidence = new ArrayList<>();
                    while (j < recs.size() && recs.get(j).value() <= 0 && "NORMAL".equals(recs.get(j).status())
                            && recs.get(j).flow() > 0
                            && (j == i || Duration.between(recs.get(j - 1).time(), recs.get(j).time()).toMinutes() <= 60)) {
                        if (evidence.size() < 8) {
                            evidence.add(recs.get(j).time().format(HM) + " 实测 " + fmt(recs.get(j).value())
                                    + "，流量 " + fmt(recs.get(j).flow()));
                        }
                        j++;
                    }
                    saveClue(point, pollutantCode, date, completeness,
                            new ClueDraft("R008", "零值负值异常", "MEDIUM", r.time(), recs.get(j - 1).time(), 0, 0,
                                    evidence, pollutant.name() + " 生产状态下出现零值或负值"), batchNo);
                    i = j;
                } else {
                    i++;
                }
            }
        }

        if (enabled.contains("R009")) {
            int i = 0;
            while (i < recs.size()) {
                Rec r = recs.get(i);
                if (isEdge(r, limit)) {
                    int j = i;
                    double min = r.value();
                    double max = r.value();
                    double sum = r.value();
                    while (j + 1 < recs.size() && isEdge(recs.get(j + 1), limit)
                            && Duration.between(recs.get(j).time(), recs.get(j + 1).time()).toMinutes() <= 60) {
                        j++;
                        min = Math.min(min, recs.get(j).value());
                        max = Math.max(max, recs.get(j).value());
                        sum += recs.get(j).value();
                    }
                    int count = j - i + 1;
                    if (count >= 3) {
                        double mean = sum / count;
                        double fluctuation = mean == 0 ? 0 : (max - min) / mean * 100;
                        if (fluctuation <= 5) {
                            List<String> evidence = new ArrayList<>();
                            evidence.add(recs.get(i).time().format(HM) + " 至 " + recs.get(j).time().format(HM)
                                    + " 连续 " + count + " 小时处于限值 90%—100%");
                            evidence.add("均值 " + fmt(mean) + "，波动 " + fmt(fluctuation) + "%，限值 " + fmt(limit));
                            saveClue(point, pollutantCode, date, completeness,
                                    new ClueDraft("R009", "卡边排放", "LOW", recs.get(i).time(), recs.get(j).time(),
                                            mean, limit, evidence, pollutant.name() + " 连续卡边排放"), batchNo);
                        }
                    }
                    i = j + 1;
                } else {
                    i++;
                }
            }
        }
    }

    private boolean isEdge(Rec r, double limit) {
        return "NORMAL".equals(r.status()) && r.value() >= limit * 0.9 && r.value() <= limit;
    }

    private void saveClue(MockSourceService.PointDef point, String pollutantCode, LocalDate date, int completeness,
                          ClueDraft draft, String batchNo) {
        String fingerprint = draft.ruleCode() + "|" + point.id() + "|" + pollutantCode + "|" + draft.start();
        Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM clue WHERE fingerprint=?", Integer.class, fingerprint);
        if (exists != null && exists > 0) return;
        int certainty = switch (draft.ruleCode()) {
            case "R001" -> 95;
            case "R005" -> 92;
            case "R008" -> 85;
            case "R002" -> 82;
            case "R003" -> 78;
            case "R007" -> 70;
            case "R009" -> 60;
            default -> 72;
        };
        int credibility = Math.max(20, Math.min(98,
                (int) Math.round(certainty * 0.45 + completeness * 0.35 + 60 * 0.20)));
        Map<String, Object> evidence = new LinkedHashMap<>();
        evidence.put("ruleCode", draft.ruleCode());
        evidence.put("ruleName", draft.ruleName());
        evidence.put("summary", draft.summary());
        evidence.put("pointId", point.id());
        evidence.put("pointName", point.pointName());
        evidence.put("outletName", point.outletName());
        evidence.put("pollutant", pollutantCode);
        evidence.put("limit", MockSourceService.pollutant(pollutantCode).limit());
        evidence.put("values", draft.evidence());
        Map<String, Object> credibilityJson = new LinkedHashMap<>();
        credibilityJson.put("dataCompleteness", completeness);
        credibilityJson.put("ruleCertainty", certainty);
        credibilityJson.put("historyConsistency", 60);
        credibilityJson.put("version", "cred-v1");
        String clueNo = nextClueNo(date);
        try {
            jdbc.update("""
                    INSERT INTO clue(clue_no,enterprise_id,point_id,pollutant_code,rule_code,rule_name,severity,
                        start_time,end_time,trigger_value,threshold_value,evidence_json,fingerprint,batch_no,status,
                        source,credibility,credibility_json,ai_status)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """, clueNo, point.enterpriseId(), point.id(), pollutantCode, draft.ruleCode(), draft.ruleName(),
                    draft.severity(), Timestamp.valueOf(draft.start()), Timestamp.valueOf(draft.end()),
                    draft.trigger(), draft.threshold(), objectMapper.writeValueAsString(evidence), fingerprint,
                    batchNo, "PENDING", "AUTO", credibility, objectMapper.writeValueAsString(credibilityJson), "NONE");
        } catch (Exception e) {
            throw new IllegalStateException("保存线索失败: " + e.getMessage(), e);
        }
    }

    private int countClues() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM clue", Integer.class);
        return n == null ? 0 : n;
    }

    private String fmt(double v) {
        return String.format("%.2f", v);
    }
    private String nextClueNo(LocalDate date) {
        String prefix = "CL" + date.format(DateTimeFormatter.BASIC_ISO_DATE);
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM clue WHERE clue_no LIKE ?", Integer.class, prefix + "%");
        int seq = (count == null ? 0 : count) + 1;
        String clueNo;
        do {
            clueNo = prefix + String.format("%04d", seq++);
        } while (jdbc.queryForObject(
                "SELECT COUNT(*) FROM clue WHERE clue_no=?", Integer.class, clueNo) > 0);
        return clueNo;
    }

}
