package com.fixedsource.controller;

import com.fixedsource.security.PermissionStore;
import com.fixedsource.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class PermissionController {

    private final PermissionStore permissionStore;

    public PermissionController(PermissionStore permissionStore) {
        this.permissionStore = permissionStore;
    }

    @GetMapping("/api/permissions")
    public Map<String, Object> matrix(HttpServletRequest request) {
        AuthService.User user = (AuthService.User) request.getAttribute("user");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("permissions", permissionStore.permissions());
        result.put("roles", permissionStore.roles());
        result.put("mine", permissionStore.of(user == null ? "" : user.role()));
        return result;
    }
}
