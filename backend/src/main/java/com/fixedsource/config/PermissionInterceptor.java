package com.fixedsource.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fixedsource.security.PermissionStore;
import com.fixedsource.security.Permissions;
import com.fixedsource.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * 接口级权限校验：按「方法 + 路径」匹配到权限点，再对照角色矩阵。
 * 未配置规则的接口只要求登录，便于扩展；敏感动作必须显式登记规则。
 */
@Component
public class PermissionInterceptor implements HandlerInterceptor {

    private record Rule(String method, String pattern, String permission) {}

    private static final List<Rule> RULES = List.of(
            rule("GET", "/api/workbench", Permissions.WORKBENCH_VIEW),

            rule("GET", "/api/dashboard/**", Permissions.DASHBOARD_VIEW),
            rule("GET", "/api/cockpit/**", Permissions.COCKPIT_VIEW),

            rule("GET", "/api/enterprises/**", Permissions.ENTERPRISE_VIEW),
            rule("GET", "/api/risk/**", Permissions.ENTERPRISE_VIEW),
            rule("GET", "/api/monitoring/**", Permissions.MONITORING_VIEW),
            rule("POST", "/api/enterprises", Permissions.ENTERPRISE_EDIT),
            rule("POST", "/api/enterprises/**", Permissions.ENTERPRISE_EDIT),
            rule("PUT", "/api/enterprises/**", Permissions.ENTERPRISE_EDIT),
            rule("PUT", "/api/monitor-points/**", Permissions.ENTERPRISE_EDIT),

            rule("GET", "/api/events/**", Permissions.EVENT_VIEW),
            rule("POST", "/api/events/*/split", Permissions.EVENT_REVIEW),
            rule("POST", "/api/events/merge", Permissions.EVENT_REVIEW),
            rule("POST", "/api/events/*/report", Permissions.REPORT_GENERATE),
            rule("GET", "/api/clues/**", Permissions.EVENT_VIEW),
            rule("POST", "/api/clues/*/confirm", Permissions.EVENT_REVIEW),
            rule("POST", "/api/clues/*/ai-assessment", Permissions.EVENT_ASSESS),
            rule("POST", "/api/clues/manual", Permissions.EVENT_ASSESS),

            rule("GET", "/api/inspection-tasks/**", Permissions.TASK_VIEW),
            rule("POST", "/api/inspection-tasks", Permissions.TASK_MANAGE),
            rule("POST", "/api/inspection-tasks/*/dispatch", Permissions.TASK_MANAGE),
            rule("POST", "/api/inspection-tasks/*/urge", Permissions.TASK_MANAGE),
            rule("POST", "/api/inspection-tasks/*/close", Permissions.TASK_MANAGE),
            rule("POST", "/api/inspection-tasks/*/feedback", Permissions.TASK_FEEDBACK),

            rule("GET", "/api/mobile/tasks/**", Permissions.MOBILE_TASK),
            rule("POST", "/api/mobile/tasks/*/accept", Permissions.MOBILE_TASK),
            rule("POST", "/api/mobile/tasks/*/feedback", Permissions.MOBILE_TASK),

            rule("GET", "/api/data-quality/**", Permissions.QUALITY_VIEW),
            rule("GET", "/api/rules", Permissions.RULE_VIEW),
            rule("PUT", "/api/rules/**", Permissions.RULE_MANAGE),
            rule("GET", "/api/backtests/**", Permissions.BACKTEST_VIEW),
            rule("POST", "/api/backtests", Permissions.BACKTEST_RUN),
            rule("GET", "/api/test-data/**", Permissions.TESTDATA_VIEW),

            rule("GET", "/api/collect-batches/**", Permissions.COLLECT_VIEW),
            rule("POST", "/api/collect-batches", Permissions.COLLECT_RUN),
            rule("GET", "/api/integration/**", Permissions.INTEGRATION_VIEW),
            rule("POST", "/api/integration/**", Permissions.INTEGRATION_MANAGE),

            rule("GET", "/api/data-service/v1/**", Permissions.DATAHUB_VIEW),
            rule("GET", "/api/data-hub/**", Permissions.DATAHUB_VIEW),
            rule("POST", "/api/data-hub/**", Permissions.DATAHUB_MANAGE),
            rule("PUT", "/api/data-hub/**", Permissions.DATAHUB_MANAGE),
            rule("GET", "/api/data-sources/**", Permissions.DATASOURCE_MANAGE),
            rule("PUT", "/api/data-sources/**", Permissions.DATASOURCE_MANAGE),

            rule("GET", "/api/reports/**", Permissions.REPORT_VIEW),
            rule("POST", "/api/files", Permissions.FILE_UPLOAD),
            rule("GET", "/api/jev/evaluation", Permissions.JEV_EVALUATE),
            rule("POST", "/api/jev/evaluation/apply", Permissions.JEV_TUNE),
            rule("GET", "/api/settings", Permissions.PERMISSION_VIEW),
            rule("PUT", "/api/settings/**", Permissions.PERMISSION_MANAGE),
            rule("POST", "/api/settings/reset", Permissions.PERMISSION_MANAGE),
            rule("GET", "/api/permissions", Permissions.PERMISSION_VIEW)
    );

    private static final Set<String> ALLOW_WITHOUT_PERMISSION = Set.of(
            "/api/auth/login", "/api/mobile/auth/login", "/api/auth/me", "/api/health"
    );

    private final ObjectMapper objectMapper;
    private final PermissionStore permissionStore;
    private final AntPathMatcher pathMatcher = new AntPathMatcher();

    public PermissionInterceptor(ObjectMapper objectMapper, PermissionStore permissionStore) {
        this.objectMapper = objectMapper;
        this.permissionStore = permissionStore;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) return true;
        String path = request.getRequestURI();
        String method = request.getMethod();
        String required = null;
        for (Rule rule : RULES) {
            if (rule.method().equalsIgnoreCase(method) && pathMatcher.match(rule.pattern(), path)) {
                required = rule.permission();
                break;
            }
        }
        if (required == null) {
            if (ALLOW_WITHOUT_PERMISSION.contains(path)) return true;
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            writeJson(response, Map.of("message", "该接口未开放给当前角色", "requiredPermission", "unregistered"));
            return false;
        }

        AuthService.User user = (AuthService.User) request.getAttribute("user");
        if (user == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            writeJson(response, Map.of("message", "登录已失效，请重新登录"));
            return false;
        }
        if (permissionStore.has(user.role(), required)) return true;

        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        writeJson(response, Map.of(
                "message", "当前角色无权执行该操作",
                "requiredPermission", required,
                "role", user.role()
        ));
        return false;
    }

    private void writeJson(HttpServletResponse response, Map<String, Object> payload) throws Exception {
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(objectMapper.writeValueAsString(payload));
    }

    private static Rule rule(String method, String pattern, String permission) {
        return new Rule(method, pattern, permission);
    }
}
