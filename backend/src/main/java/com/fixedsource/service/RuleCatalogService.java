package com.fixedsource.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * 研判规则目录：法规依据、证据要求、排除条件和处置建议的唯一来源。
 * 规则运行时配置仍存 rule_config，本服务只补齐和同步目录字段，不覆盖管理员设置的启停状态。
 */
@Service
public class RuleCatalogService {

    private static final Logger log = LoggerFactory.getLogger(RuleCatalogService.class);
    private static final String CATALOG_KEY = "rule.catalog.v2";
    private static final String BACKFILL_KEY = "rule.catalog.v2.backfill";

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final RuleEngineService ruleEngine;
    private final EventRiskService eventRiskService;
    private final AiService aiService;
    private final BacktestService backtestService;
    private final String seedEngine;

    public RuleCatalogService(JdbcTemplate jdbc, ObjectMapper objectMapper, RuleEngineService ruleEngine,
                              EventRiskService eventRiskService, AiService aiService,
                              BacktestService backtestService,
                              @Value("${app.jev.seed-engine:heuristic}") String seedEngine) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.ruleEngine = ruleEngine;
        this.eventRiskService = eventRiskService;
        this.aiService = aiService;
        this.backtestService = backtestService;
        this.seedEngine = seedEngine;
    }

    public void ensureCatalog() {
        List<JsonNode> defs = loadDefinitions();
        int inserted = 0;
        int updated = 0;
        for (JsonNode d : defs) {
            String code = d.path("code").asText();
            Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM rule_config WHERE rule_code=?", Integer.class, code);
            if (exists != null && exists > 0) {
                jdbc.update("""
                        UPDATE rule_config SET name=?, category=?, risk_type=?, granularity=?, window_hours=?,
                            threshold_expr=?, auto_judge=?, version=?, description=?, legal_basis=?, standard_ref=?,
                            evidence_required=?, exclusion_conditions=?, disposition=?, severity_default=?,
                            confidence_base=?, data_deps=?, sort_no=?
                        WHERE rule_code=?
                        """, text(d, "name"), text(d, "category"), text(d, "riskType"), text(d, "granularity"),
                        d.path("windowHours").asInt(24), text(d, "thresholdExpr"), d.path("autoJudge").asBoolean(),
                        text(d, "version"), text(d, "description"), text(d, "legalBasis"), text(d, "standardRef"),
                        join(d.path("evidenceRequired")), join(d.path("exclusionConditions")), text(d, "disposition"),
                        text(d, "severityDefault"), d.path("confidenceBase").asInt(60), text(d, "dataDeps"),
                        d.path("sortNo").asInt(999), code);
                updated++;
            } else {
                jdbc.update("""
                        INSERT INTO rule_config(rule_code,name,category,risk_type,granularity,window_hours,threshold_expr,
                            enabled,auto_judge,version,description,legal_basis,standard_ref,evidence_required,
                            exclusion_conditions,disposition,severity_default,confidence_base,data_deps,sort_no)
                        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                        """, code, text(d, "name"), text(d, "category"), text(d, "riskType"), text(d, "granularity"),
                        d.path("windowHours").asInt(24), text(d, "thresholdExpr"), d.path("enabled").asBoolean(),
                        d.path("autoJudge").asBoolean(), text(d, "version"), text(d, "description"),
                        text(d, "legalBasis"), text(d, "standardRef"), join(d.path("evidenceRequired")),
                        join(d.path("exclusionConditions")), text(d, "disposition"), text(d, "severityDefault"),
                        d.path("confidenceBase").asInt(60), text(d, "dataDeps"), d.path("sortNo").asInt(999));
                inserted++;
            }
        }
        mark(CATALOG_KEY);
        log.info("Rule catalog ready: {} inserted, {} updated", inserted, updated);
    }

    /**
     * 老库升级：新规则首次出现时回放历史数据，补线索、事件和研判；只执行一次。
     */
    public void backfillIfNeeded() {
        if (hasMarker(BACKFILL_KEY)) return;
        Integer autoRules = jdbc.queryForObject(
                "SELECT COUNT(*) FROM rule_config WHERE auto_judge=TRUE", Integer.class);
        if (autoRules == null || autoRules == 0) return;
        Integer existing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM clue WHERE rule_code IN ('R007','R008','R009')", Integer.class);
        if (existing != null && existing > 0) {
            mark(BACKFILL_KEY);
            return;
        }
        String minDate = jdbc.queryForObject(
                "SELECT FORMATDATETIME(MIN(monitor_time),'yyyy-MM-dd') FROM monitoring_record", String.class);
        String maxDate = jdbc.queryForObject(
                "SELECT FORMATDATETIME(MAX(monitor_time),'yyyy-MM-dd') FROM monitoring_record", String.class);
        if (minDate == null || maxDate == null) {
            mark(BACKFILL_KEY);
            return;
        }
        LocalDate start = LocalDate.parse(minDate);
        LocalDate end = LocalDate.parse(maxDate);
        log.info("Rule catalog backfill from {} to {}", start, end);
        String batchNo = "RULE-V2-BACKFILL";
        LocalDate d = start;
        while (!d.isAfter(end)) {
            ruleEngine.runForDate(d, batchNo);
            eventRiskService.rebuildForDate(d);
            d = d.plusDays(1);
        }
        for (LocalDate day = start; !day.isAfter(end); day = day.plusDays(1)) {
            aiService.assessNewClues(day, seedEngine);
        }
        for (LocalDate day = start; !day.isAfter(end); day = day.plusDays(1)) {
            eventRiskService.rebuildForDate(day);
        }
        eventRiskService.rebuildRiskForAll();
        try {
            backtestService.run(LocalDate.now().minusDays(7), LocalDate.now(), "system");
        } catch (Exception e) {
            log.warn("Backtest after rule catalog backfill failed: {}", e.getMessage());
        }
        mark(BACKFILL_KEY);
        log.info("Rule catalog backfill completed");
    }

    private List<JsonNode> loadDefinitions() {
        try (InputStream in = new ClassPathResource("knowledge/judge-rules.json").getInputStream()) {
            JsonNode root = objectMapper.readTree(in);
            List<JsonNode> list = new ArrayList<>();
            root.forEach(list::add);
            return list;
        } catch (Exception e) {
            throw new IllegalStateException("加载研判规则目录失败: " + e.getMessage(), e);
        }
    }

    private String text(JsonNode node, String field) {
        return node.path(field).asText("");
    }

    private String join(JsonNode array) {
        List<String> items = new ArrayList<>();
        array.forEach(item -> items.add(item.asText()));
        return String.join("；", items);
    }

    private boolean hasMarker(String key) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM app_setting WHERE setting_key=? AND setting_value='done'", Integer.class, key);
        return count != null && count > 0;
    }

    private void mark(String key) {
        jdbc.update("""
                MERGE INTO app_setting(setting_key,setting_value,updated_at)
                KEY(setting_key) VALUES (?, 'done', CURRENT_TIMESTAMP)
                """, key);
    }
}
