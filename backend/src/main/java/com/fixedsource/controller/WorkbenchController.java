package com.fixedsource.controller;

import com.fixedsource.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 角色化工作台：同一套前端，按登录角色下发各自的任务模块与待办。
 * 不做独立前端，也不按角色复制页面。
 */
@RestController
public class WorkbenchController {

    private final JdbcTemplate jdbc;
    private final AuthService authService;

    public WorkbenchController(JdbcTemplate jdbc, AuthService authService) {
        this.jdbc = jdbc;
        this.authService = authService;
    }

    @GetMapping("/api/workbench")
    public Map<String, Object> workbench(HttpServletRequest request) {
        AuthService.User user = (AuthService.User) request.getAttribute("user");
        String role = user == null ? "analyst" : user.role();
        int batchToday = n("SELECT COUNT(*) FROM collect_batch WHERE biz_date = CURRENT_DATE");
        int batchFailed = n("SELECT COUNT(*) FROM collect_batch WHERE biz_date = CURRENT_DATE AND (status <> 'SUCCESS' OR failed_count > 0)");
        int cluesToday = n("SELECT COUNT(*) FROM clue WHERE CAST(start_time AS DATE) = CURRENT_DATE AND status <> 'REVOKED'");
        int aiPending = n("SELECT COUNT(*) FROM clue WHERE ai_status='NONE' AND status NOT IN ('REVOKED','CLOSED')");
        int reviewPending = n("SELECT COUNT(*) FROM abnormal_event WHERE status='PENDING'");
        int reviewP1 = n("SELECT COUNT(*) FROM abnormal_event WHERE status='PENDING' AND priority='P1'");
        int taskPending = n("SELECT COUNT(*) FROM inspection_task WHERE status='PENDING_DISPATCH'");
        int taskDispatched = n("SELECT COUNT(*) FROM inspection_task WHERE status IN ('DISPATCHED','IN_PROGRESS')");
        int taskFeedback = n("SELECT COUNT(*) FROM inspection_task WHERE status='FEEDBACK'");
        int taskOverdue = n("SELECT COUNT(*) FROM inspection_task WHERE status NOT IN ('CLOSED','FEEDBACK') AND due_at < CURRENT_TIMESTAMP");
        int closedEvents = n("SELECT COUNT(*) FROM abnormal_event WHERE status='CLOSED'");
        int highRisk = n("SELECT COUNT(*) FROM enterprise WHERE (status='ACTIVE' OR status IS NULL) AND risk_level='A'");
        int qualityOpen = n("SELECT COUNT(*) FROM data_quality_issue WHERE status='OPEN'");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("userName", user == null ? "" : user.name());
        result.put("role", role);
        result.put("roleLabel", user == null ? "监测分析人员" : user.roleLabel());
        result.put("date", LocalDate.now().toString());
        result.put("pipeline", pipeline(batchToday, batchFailed, cluesToday, aiPending, reviewPending,
                taskPending, taskDispatched, taskFeedback, closedEvents));
        result.put("kpis", switch (role) {
            case "reviewer" -> kpis(
                    kpi("待复核事件", reviewPending, "件", "等待人工研判", "amber"),
                    kpi("P1 待复核", reviewP1, "件", "优先处置", "red"),
                    kpi("待下发任务", taskPending, "件", "确认后待派单", "navy"),
                    kpi("超时任务", taskOverdue, "件", "已超过 SLA", "red"));
            case "admin" -> kpis(
                    kpi("今日批次", batchToday, "个", "应收数据已入库", "navy"),
                    kpi("失败批次", batchFailed, "个", "需排查采集链路", "red"),
                    kpi("质量问题", qualityOpen, "条", "待处理数据异常", "amber"),
                    kpi("超时任务", taskOverdue, "件", "已超过 SLA", "red"));
            case "inspector" -> kpis(
                    kpi("待接收", n("SELECT COUNT(*) FROM inspection_task WHERE status='DISPATCHED'"), "件", "已下发未接收", "amber"),
                    kpi("执行中", n("SELECT COUNT(*) FROM inspection_task WHERE status='IN_PROGRESS'"), "件", "现场处理中", "navy"),
                    kpi("已反馈", taskFeedback, "件", "等待审核", "teal"),
                    kpi("超时任务", taskOverdue, "件", "注意时限", "red"));
            default -> kpis(
                    kpi("今日采集", batchToday, "批次", batchFailed > 0 ? "存在异常批次" : "采集正常", "navy"),
                    kpi("今日新线索", cluesToday, "条", "规则命中生成", "teal"),
                    kpi("待研判线索", aiPending, "条", "尚未生成 AI/JEV", "amber"),
                    kpi("高风险企业", highRisk, "家", "A 级风险", "red"));
        });
        result.put("modules", switch (role) {
            case "reviewer" -> reviewerModules();
            case "admin" -> adminModules();
            case "inspector" -> inspectorModules();
            default -> analystModules();
        });
        return result;
    }

    private List<Map<String, Object>> pipeline(int batchToday, int batchFailed, int cluesToday, int aiPending,
                                               int reviewPending, int taskPending, int taskDispatched,
                                               int taskFeedback, int closedEvents) {
        List<Map<String, Object>> list = new ArrayList<>();
        list.add(step("collect", "数据采集", batchToday, batchFailed > 0 ? "有失败批次" : "今日批次", batchFailed > 0 ? "alert" : "ok", "/collect"));
        list.add(step("clue", "线索生成", cluesToday, "今日新增", cluesToday > 0 ? "ok" : "idle", "/events"));
        list.add(step("assess", "AI / JEV 研判", aiPending, "待研判线索", aiPending > 0 ? "warn" : "ok", "/events"));
        list.add(step("review", "人工确认", reviewPending, "待复核事件", reviewPending > 0 ? "alert" : "ok", "/events"));
        list.add(step("task", "生成任务", taskPending, "待下发", taskPending > 0 ? "warn" : "ok", "/tasks"));
        list.add(step("dispatch", "现场执行", taskDispatched, "已下发/执行中", "idle", "/tasks"));
        list.add(step("feedback", "反馈审核", taskFeedback, "待审核反馈", taskFeedback > 0 ? "warn" : "ok", "/tasks"));
        list.add(step("close", "报告归档", closedEvents, "已闭环事件", closedEvents > 0 ? "ok" : "idle", "/reports"));
        return list;
    }

    private List<Map<String, Object>> reviewerModules() {
        List<Map<String, Object>> modules = new ArrayList<>();
        int pendingCount = n("SELECT COUNT(*) FROM abnormal_event WHERE status='PENDING'");
        modules.add(module("review-events", "待复核事件", "按 P1→P3 排序，点开进入案件页完成研判", pendingCount, "/events", "查看全部",
                eventItems(5)));
        int pendingTask = n("SELECT COUNT(*) FROM inspection_task WHERE status='PENDING_DISPATCH'");
        modules.add(module("pending-tasks", "待下发任务", "线索已确认，等待派单到现场", pendingTask, "/tasks", "去下发",
                taskItems(taskSql("PENDING_DISPATCH", 5), "PENDING_DISPATCH")));
        int feedback = n("SELECT COUNT(*) FROM inspection_task WHERE status='FEEDBACK'");
        modules.add(module("feedback-tasks", "待审核反馈", "现场已提交，需要审核并决定是否闭环", feedback, "/tasks", "去审核",
                taskItems(taskSql("FEEDBACK", 5), "FEEDBACK")));
        int overdue = n("SELECT COUNT(*) FROM inspection_task WHERE status NOT IN ('CLOSED','FEEDBACK') AND due_at < CURRENT_TIMESTAMP");
        modules.add(module("overdue-tasks", "超时督办", "超过 SLA 时限，优先催办", overdue, "/tasks", "去督办",
                taskItems("""
                        SELECT t.id, t.task_no AS taskNo, t.title, t.status, t.dueAt, t.enterpriseName
                        FROM (SELECT t.id, t.task_no, t.title, t.status,
                                     FORMATDATETIME(t.due_at,'yyyy-MM-dd HH:mm') AS dueAt,
                                     e.name AS enterpriseName
                              FROM inspection_task t JOIN enterprise e ON e.id=t.enterprise_id
                              WHERE t.status NOT IN ('CLOSED','FEEDBACK') AND t.due_at < CURRENT_TIMESTAMP
                              ORDER BY t.due_at LIMIT 5) t
                        """, "OVERDUE")));
        return modules;
    }

    private List<Map<String, Object>> analystModules() {
        List<Map<String, Object>> modules = new ArrayList<>();
        int aiPending = n("SELECT COUNT(*) FROM clue WHERE ai_status='NONE' AND status NOT IN ('REVOKED','CLOSED')");
        modules.add(module("ai-pending", "待研判线索", "尚未生成 AI / JEV 结论，建议先跑辅助判断", aiPending, "/events", "去研判",
                clueItems(5)));
        int batchIssue = n("SELECT COUNT(*) FROM collect_batch WHERE status <> 'SUCCESS' OR failed_count > 0");
        modules.add(module("collect-issues", "采集异常", "失败或缺失批次，先确认数据是否可用", batchIssue, "/collect", "查看批次",
                batchItems(4)));
        int quality = n("SELECT COUNT(*) FROM data_quality_issue WHERE status='OPEN'");
        modules.add(module("quality-issues", "数据质量问题", "缺失、恒值、突变等待处理", quality, "/data-quality", "去排查",
                qualityItems(5)));
        int highRisk = n("SELECT COUNT(*) FROM enterprise WHERE (status='ACTIVE' OR status IS NULL) AND risk_level='A'");
        modules.add(module("high-risk", "高风险企业", "A 级风险，建议优先查看画像和近期事件", highRisk, "/enterprises", "查看画像",
                enterpriseItems(5)));
        return modules;
    }

    private List<Map<String, Object>> adminModules() {
        List<Map<String, Object>> modules = new ArrayList<>();
        int batchIssue = n("SELECT COUNT(*) FROM collect_batch WHERE status <> 'SUCCESS' OR failed_count > 0");
        modules.add(module("collect-issues", "采集失败/异常", "排查数据源、批次和补采", batchIssue, "/collect", "查看批次",
                batchItems(5)));
        int quality = n("SELECT COUNT(*) FROM data_quality_issue WHERE status='OPEN'");
        modules.add(module("quality-issues", "数据质量问题", "按类型和点位排查数据异常", quality, "/data-quality", "去排查",
                qualityItems(5)));
        int outboxFailed = n("SELECT COUNT(*) FROM dispatch_outbox WHERE status='FAILED'");
        modules.add(module("dispatch-issues", "下发异常", "outbox 失败消息，可重试下发", outboxFailed, "/integration", "去对账",
                outboxItems(5)));
        int overdue = n("SELECT COUNT(*) FROM inspection_task WHERE status NOT IN ('CLOSED','FEEDBACK') AND due_at < CURRENT_TIMESTAMP");
        modules.add(module("overdue-tasks", "超时任务", "超过 SLA，可能影响闭环率", overdue, "/tasks", "查看任务",
                taskItems(taskSql("OVERDUE", 5), "OVERDUE")));
        return modules;
    }

    private List<Map<String, Object>> inspectorModules() {
        List<Map<String, Object>> modules = new ArrayList<>();
        int dispatched = n("SELECT COUNT(*) FROM inspection_task WHERE status='DISPATCHED'");
        modules.add(module("mobile-new", "待接收任务", "在移动端接收后开始现场核查", dispatched, "/m/tasks", "打开移动端",
                mobileItems("DISPATCHED")));
        int doing = n("SELECT COUNT(*) FROM inspection_task WHERE status='IN_PROGRESS'");
        modules.add(module("mobile-doing", "执行中任务", "拍照取证并提交反馈", doing, "/m/tasks", "打开移动端",
                mobileItems("IN_PROGRESS")));
        int feedback = n("SELECT COUNT(*) FROM inspection_task WHERE status='FEEDBACK'");
        modules.add(module("mobile-feedback", "已反馈任务", "反馈已提交，等待审核", feedback, "/m/tasks", "查看任务",
                mobileItems("FEEDBACK")));
        return modules;
    }

    private Map<String, Object> module(String key, String title, String desc, int count, String path,
                                       String actionLabel, List<Map<String, Object>> items) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("title", title);
        m.put("desc", desc);
        m.put("count", count);
        m.put("path", path);
        m.put("actionLabel", actionLabel);
        m.put("items", items);
        return m;
    }

    private Map<String, Object> step(String key, String label, int count, String hint, String tone, String path) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("key", key);
        m.put("label", label);
        m.put("count", count);
        m.put("hint", hint);
        m.put("tone", tone);
        m.put("path", path);
        return m;
    }

    private Map<String, Object> kpi(String label, int value, String unit, String hint, String tone) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("label", label);
        m.put("value", value);
        m.put("unit", unit);
        m.put("hint", hint);
        m.put("tone", tone);
        return m;
    }

    private List<Map<String, Object>> kpis(Map<String, Object>... items) {
        return List.of(items);
    }

    private String taskSql(String status, int limit) {
        String condition = "OVERDUE".equals(status)
                ? "t.status NOT IN ('CLOSED','FEEDBACK') AND t.due_at < CURRENT_TIMESTAMP"
                : "t.status='" + status + "'";
        return """
                SELECT t.id, t.task_no AS taskNo, t.title, t.status, t.dueAt, t.enterpriseName
                FROM (SELECT t.id, t.task_no, t.title, t.status,
                             FORMATDATETIME(t.due_at,'yyyy-MM-dd HH:mm') AS dueAt,
                             e.name AS enterpriseName
                      FROM inspection_task t JOIN enterprise e ON e.id=t.enterprise_id
                      WHERE %s
                      ORDER BY t.id DESC LIMIT %d) t
                """.formatted(condition, limit);
    }

    private List<Map<String, Object>> taskItems(String sql, String state) {
        List<Map<String, Object>> rows = jdbc.queryForList(sql);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String tag = switch (state) {
                case "PENDING_DISPATCH" -> "待下发";
                case "DISPATCHED" -> "待接收";
                case "IN_PROGRESS" -> "执行中";
                case "FEEDBACK" -> "待审核";
                case "OVERDUE" -> "超时";
                default -> "执行中";
            };
            items.add(item(row.get("id"), String.valueOf(row.get("title")),
                    row.get("taskNo") + " · " + row.get("enterpriseName"),
                    "截止 " + row.get("dueAt"), tag, "OVERDUE".equals(state) ? "red" : "amber", "/tasks"));
        }
        return items;
    }

    private List<Map<String, Object>> eventItems(int limit) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT ev.id, ev.title, ev.priority, ev.credibility,
                       FORMATDATETIME(ev.start_time,'yyyy-MM-dd HH:mm') AS startTime,
                       e.name AS enterpriseName, po.name AS pollutantName
                FROM abnormal_event ev
                JOIN enterprise e ON e.id=ev.enterprise_id
                JOIN pollutant po ON po.code=ev.pollutant_code
                WHERE ev.status='PENDING'
                ORDER BY CASE ev.priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 ELSE 3 END, ev.start_time DESC
                LIMIT ?
                """, limit);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String priority = String.valueOf(row.get("priority"));
            String tone = "P1".equals(priority) ? "red" : "P2".equals(priority) ? "amber" : "navy";
            items.add(item(row.get("id"), String.valueOf(row.get("title")),
                    row.get("enterpriseName") + " · " + row.get("pollutantName"),
                    row.get("startTime") + " · 可信度 " + row.get("credibility"),
                    priority, tone, "/events/" + row.get("id")));
        }
        return items;
    }

    private List<Map<String, Object>> clueItems(int limit) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT c.id, c.clue_no AS clueNo, c.rule_name AS ruleName, c.severity,
                       c.event_id AS eventId,
                       FORMATDATETIME(c.start_time,'yyyy-MM-dd HH:mm') AS startTime,
                       e.name AS enterpriseName, po.name AS pollutantName
                FROM clue c
                JOIN enterprise e ON e.id=c.enterprise_id
                LEFT JOIN pollutant po ON po.code=c.pollutant_code
                WHERE c.ai_status='NONE' AND c.status NOT IN ('REVOKED','CLOSED')
                ORDER BY c.start_time DESC LIMIT ?
                """, limit);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String path = row.get("eventId") == null ? "/events" : "/events/" + row.get("eventId");
            items.add(item(row.get("id"), String.valueOf(row.get("ruleName")),
                    row.get("enterpriseName") + " · " + row.get("pollutantName"),
                    row.get("startTime") + " · " + row.get("clueNo"),
                    "待研判", "amber", path));
        }
        return items;
    }

    private List<Map<String, Object>> batchItems(int limit) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, batch_no AS batchNo, status, failed_count AS failedCount,
                       expected_count AS expectedCount, received_count AS receivedCount,
                       FORMATDATETIME(biz_date,'yyyy-MM-dd') AS bizDate
                FROM collect_batch
                WHERE status <> 'SUCCESS' OR failed_count > 0
                ORDER BY id DESC LIMIT ?
                """, limit);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            items.add(item(row.get("id"), "批次 " + row.get("batchNo"),
                    "业务日 " + row.get("bizDate") + " · 失败 " + row.get("failedCount") + " 条",
                    "应收 " + row.get("expectedCount") + " / 实收 " + row.get("receivedCount"),
                    String.valueOf(row.get("status")), "red", "/collect"));
        }
        return items;
    }

    private List<Map<String, Object>> qualityItems(int limit) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT q.id, q.issue_type AS issueType, q.severity, q.detail,
                       FORMATDATETIME(q.monitor_date,'yyyy-MM-dd') AS monitorDate,
                       e.name AS enterpriseName, po.name AS pollutantName
                FROM data_quality_issue q
                LEFT JOIN enterprise e ON e.id=q.enterprise_id
                LEFT JOIN pollutant po ON po.code=q.pollutant_code
                WHERE q.status='OPEN'
                ORDER BY q.monitor_date DESC, q.severity
                LIMIT ?
                """, limit);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String detail = row.get("detail") == null ? "数据异常待核实" : String.valueOf(row.get("detail"));
            items.add(item(row.get("id"), String.valueOf(row.get("issueType")),
                    row.get("enterpriseName") + " · " + row.get("pollutantName"),
                    row.get("monitorDate") + " · " + detail,
                    String.valueOf(row.get("severity")), "amber", "/data-quality"));
        }
        return items;
    }

    private List<Map<String, Object>> enterpriseItems(int limit) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT id, name, industry, region, risk_score AS riskScore, risk_level AS riskLevel
                FROM enterprise
                WHERE (status='ACTIVE' OR status IS NULL) AND risk_level='A'
                ORDER BY risk_score DESC LIMIT ?
                """, limit);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            items.add(item(row.get("id"), String.valueOf(row.get("name")),
                    row.get("industry") + " · " + row.get("region"),
                    "风险分 " + row.get("riskScore"), String.valueOf(row.get("riskLevel")), "red",
                    "/enterprises/" + row.get("id")));
        }
        return items;
    }

    private List<Map<String, Object>> outboxItems(int limit) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT o.id, o.message_no AS messageNo, o.task_no AS taskNo, o.status,
                       o.retry_count AS retryCount, e.name AS enterpriseName
                FROM dispatch_outbox o
                LEFT JOIN inspection_task t ON t.id=o.task_id
                LEFT JOIN enterprise e ON e.id=t.enterprise_id
                WHERE o.status='FAILED'
                ORDER BY o.id DESC LIMIT ?
                """, limit);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            items.add(item(row.get("id"), "下发失败 " + row.get("taskNo"),
                    String.valueOf(row.get("enterpriseName")),
                    "消息 " + row.get("messageNo") + " · 重试 " + row.get("retryCount") + " 次",
                    "FAILED", "red", "/integration"));
        }
        return items;
    }

    private List<Map<String, Object>> mobileItems(String status) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.id, t.task_no AS taskNo, t.title, t.status,
                       FORMATDATETIME(t.due_at,'yyyy-MM-dd HH:mm') AS dueAt,
                       e.name AS enterpriseName
                FROM inspection_task t JOIN enterprise e ON e.id=t.enterprise_id
                WHERE t.status=?
                ORDER BY t.id DESC LIMIT 5
                """, status);
        List<Map<String, Object>> items = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String tag = switch (status) {
                case "DISPATCHED" -> "待接收";
                case "IN_PROGRESS" -> "执行中";
                case "FEEDBACK" -> "已反馈";
                default -> status;
            };
            items.add(item(row.get("id"), String.valueOf(row.get("title")),
                    row.get("taskNo") + " · " + row.get("enterpriseName"),
                    "截止 " + row.get("dueAt"), tag, "amber", "/m/tasks"));
        }
        return items;
    }

    private Map<String, Object> item(Object id, String title, String subtitle, String meta,
                                     String tag, String tagTone, String path) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("title", title);
        m.put("subtitle", subtitle);
        m.put("meta", meta);
        m.put("tag", tag);
        m.put("tagTone", tagTone);
        m.put("path", path);
        return m;
    }

    private int n(String sql, Object... args) {
        Integer value = jdbc.queryForObject(sql, Integer.class, args);
        return value == null ? 0 : value;
    }
}
