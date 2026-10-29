package com.fixedsource.controller;

import com.fixedsource.security.PermissionStore;
import com.fixedsource.security.Permissions;
import com.fixedsource.service.AuthService;
import com.fixedsource.service.FeatureFlags;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final PermissionStore permissionStore;
    private final FeatureFlags featureFlags;
    private final JdbcTemplate jdbc;

    public SettingsController(PermissionStore permissionStore, FeatureFlags featureFlags, JdbcTemplate jdbc) {
        this.permissionStore = permissionStore;
        this.featureFlags = featureFlags;
        this.jdbc = jdbc;
    }

    @GetMapping
    public Map<String, Object> get(HttpServletRequest request) {
        return payload(request);
    }

    @PutMapping("/roles/{role}")
    public Map<String, Object> updateRole(@PathVariable String role, @RequestBody Map<String, Object> body,
                                          HttpServletRequest request) {
        Set<String> permissions = new LinkedHashSet<>();
        Object raw = body.get("permissions");
        if (raw instanceof List<?> list) {
            for (Object item : list) permissions.add(String.valueOf(item));
        }
        try {
            permissionStore.updateRole(role, permissions);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        }
        audit(request, "UPDATE_ROLE_PERMISSIONS", role, permissions.toString());
        return payload(request);
    }

    @PutMapping("/features")
    public Map<String, Object> updateFeatures(@RequestBody Map<String, Object> body, HttpServletRequest request) {
        featureFlags.update(body);
        audit(request, "UPDATE_FEATURE_FLAGS", "feature", body.toString());
        return payload(request);
    }

    @PostMapping("/reset")
    public Map<String, Object> reset(HttpServletRequest request) {
        permissionStore.resetDefaults();
        audit(request, "RESET_ROLE_PERMISSIONS", "all", "恢复代码内置默认矩阵");
        return payload(request);
    }

    private Map<String, Object> payload(HttpServletRequest request) {
        AuthService.User user = (AuthService.User) request.getAttribute("user");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("roles", permissionStore.roles());
        result.put("permissions", permissionStore.permissions());
        result.put("features", featureFlags.all());
        result.put("mine", permissionStore.of(user == null ? "" : user.role()));
        result.put("tables", List.of("app_role", "app_permission", "role_permission", "app_setting"));
        result.put("permissionManageKey", Permissions.PERMISSION_MANAGE);
        return result;
    }

    private void audit(HttpServletRequest request, String action, String target, String detail) {
        AuthService.User user = (AuthService.User) request.getAttribute("user");
        String operator = user == null ? "system" : user.name();
        jdbc.update("INSERT INTO audit_log(action,target_type,target_id,operator,detail) VALUES (?,?,?,?,?)",
                action, "SETTINGS", target, operator, detail);
    }
}
