package com.fixedsource.security;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 角色权限矩阵：角色 → 权限点。前端菜单、路由、按钮和后端接口共用同一套 key。
 */
public final class Permissions {

    public static final String WORKBENCH_VIEW = "workbench:view";
    public static final String DASHBOARD_VIEW = "dashboard:view";
    public static final String COCKPIT_VIEW = "cockpit:view";
    public static final String ENTERPRISE_VIEW = "enterprise:view";
    public static final String ENTERPRISE_EDIT = "enterprise:edit";
    public static final String EVENT_VIEW = "event:view";
    public static final String EVENT_ASSESS = "event:assess";
    public static final String EVENT_REVIEW = "event:review";
    public static final String TASK_VIEW = "task:view";
    public static final String TASK_MANAGE = "task:manage";
    public static final String TASK_FEEDBACK = "task:feedback";
    public static final String MOBILE_TASK = "mobile:task";
    public static final String MONITORING_VIEW = "monitoring:view";
    public static final String QUALITY_VIEW = "quality:view";
    public static final String RULE_VIEW = "rule:view";
    public static final String RULE_MANAGE = "rule:manage";
    public static final String BACKTEST_VIEW = "backtest:view";
    public static final String BACKTEST_RUN = "backtest:run";
    public static final String TESTDATA_VIEW = "testdata:view";
    public static final String COLLECT_VIEW = "collect:view";
    public static final String COLLECT_RUN = "collect:run";
    public static final String INTEGRATION_VIEW = "integration:view";
    public static final String INTEGRATION_MANAGE = "integration:manage";
    public static final String DATAHUB_VIEW = "datahub:view";
    public static final String DATAHUB_MANAGE = "datahub:manage";
    public static final String REPORT_VIEW = "report:view";
    public static final String REPORT_GENERATE = "report:generate";
    public static final String FILE_UPLOAD = "file:upload";
    public static final String DATASOURCE_MANAGE = "datasource:manage";
    public static final String PERMISSION_VIEW = "permission:view";
    public static final String JEV_EVALUATE = "jev:evaluate";
    public static final String PERMISSION_MANAGE = "permission:manage";
    public static final String JEV_TUNE = "jev:tune";

    public record Def(String key, String label, String group) {}

    public record RoleDef(String key, String label, Set<String> permissions) {}

    public static final List<Def> DEFS = List.of(
            new Def(WORKBENCH_VIEW, "查看工作台", "基础"),
            new Def(DASHBOARD_VIEW, "查看监管大屏", "基础"),
            new Def(COCKPIT_VIEW, "查看区域态势", "基础"),
            new Def(ENTERPRISE_VIEW, "查看企业画像", "企业"),
            new Def(ENTERPRISE_EDIT, "维护企业台账", "企业"),
            new Def(EVENT_VIEW, "查看事件与线索", "研判"),
            new Def(EVENT_ASSESS, "运行 AI / JEV 辅助研判", "研判"),
            new Def(EVENT_REVIEW, "确认/撤销/拆分线索", "研判"),
            new Def(TASK_VIEW, "查看核查任务", "处置"),
            new Def(TASK_MANAGE, "生成/下发/督办/关闭任务", "处置"),
            new Def(TASK_FEEDBACK, "录入现场反馈", "处置"),
            new Def(MOBILE_TASK, "使用移动核查端", "处置"),
            new Def(MONITORING_VIEW, "查看监测数据", "数据"),
            new Def(QUALITY_VIEW, "查看数据质量", "数据"),
            new Def(RULE_VIEW, "查看规则", "规则"),
            new Def(RULE_MANAGE, "编辑规则", "规则"),
            new Def(BACKTEST_VIEW, "查看回测", "规则"),
            new Def(BACKTEST_RUN, "执行回测", "规则"),
            new Def(TESTDATA_VIEW, "查看测试数据", "规则"),
            new Def(COLLECT_VIEW, "查看采集批次", "运行"),
            new Def(COLLECT_RUN, "执行每日采集", "运行"),
            new Def(INTEGRATION_VIEW, "查看集成对账", "运行"),
            new Def(INTEGRATION_MANAGE, "重试/对账操作", "运行"),
            new Def(DATAHUB_VIEW, "查看数据共享", "共享"),
            new Def(DATAHUB_MANAGE, "发布数据包/维护订阅", "共享"),
            new Def(REPORT_VIEW, "查看核查报告", "报告"),
            new Def(REPORT_GENERATE, "生成核查报告", "报告"),
            new Def(FILE_UPLOAD, "上传附件", "文件"),
            new Def(DATASOURCE_MANAGE, "维护数据源配置", "系统"),
            new Def(JEV_EVALUATE, "查看 JEV 评估与校准", "研判"),
            new Def(JEV_TUNE, "应用 JEV 校准阈值", "研判"),
            new Def(PERMISSION_VIEW, "查看系统设置", "系统"),
            new Def(PERMISSION_MANAGE, "管理角色权限", "系统")
    );

    private static final Map<String, RoleDef> ROLES = buildRoles();

    private Permissions() {
    }

    public static Set<String> of(String role) {
        RoleDef def = ROLES.get(role);
        return def == null ? Set.of() : def.permissions();
    }

    public static boolean has(String role, String permission) {
        return of(role).contains(permission);
    }

    public static Map<String, RoleDef> roles() {
        return ROLES;
    }

    private static Map<String, RoleDef> buildRoles() {
        Set<String> analyst = setOf(
                WORKBENCH_VIEW, DASHBOARD_VIEW, COCKPIT_VIEW, ENTERPRISE_VIEW,
                EVENT_VIEW, EVENT_ASSESS, JEV_EVALUATE, TASK_VIEW, MONITORING_VIEW, QUALITY_VIEW,
                RULE_VIEW, BACKTEST_VIEW, BACKTEST_RUN, TESTDATA_VIEW,
                COLLECT_VIEW, INTEGRATION_VIEW, DATAHUB_VIEW, REPORT_VIEW, FILE_UPLOAD
        );
        Set<String> reviewer = setOf(analyst,
                ENTERPRISE_EDIT, EVENT_REVIEW, TASK_MANAGE, TASK_FEEDBACK, MOBILE_TASK, REPORT_GENERATE
        );
        Set<String> admin = new LinkedHashSet<>();
        for (Def def : DEFS) admin.add(def.key());
        Set<String> inspector = setOf(WORKBENCH_VIEW, MOBILE_TASK, TASK_FEEDBACK, FILE_UPLOAD);
        Set<String> system = setOf(DATAHUB_VIEW, DATAHUB_MANAGE);

        Map<String, RoleDef> roles = new LinkedHashMap<>();
        roles.put("analyst", new RoleDef("analyst", "监测分析人员", Set.copyOf(analyst)));
        roles.put("reviewer", new RoleDef("reviewer", "审核人员", Set.copyOf(reviewer)));
        roles.put("admin", new RoleDef("admin", "系统管理员", Set.copyOf(admin)));
        roles.put("inspector", new RoleDef("inspector", "现场核查人员", Set.copyOf(inspector)));
        roles.put("system", new RoleDef("system", "数据交换服务", Set.copyOf(system)));
        return roles;
    }

    private static Set<String> setOf(String... values) {
        Set<String> set = new LinkedHashSet<>();
        for (String value : values) set.add(value);
        return set;
    }

    private static Set<String> setOf(Set<String> base, String... extra) {
        Set<String> set = new LinkedHashSet<>(base);
        for (String value : extra) set.add(value);
        return set;
    }

    public static List<Map<String, Object>> describeRoles() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (RoleDef role : ROLES.values()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("key", role.key());
            item.put("label", role.label());
            item.put("permissions", role.permissions());
            list.add(item);
        }
        return list;
    }
}
