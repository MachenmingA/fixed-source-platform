package com.fixedsource.security;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 数据库权限源：role_permission 表是运行期唯一权威，Permissions 里的静态矩阵只用于首次 seed 与恢复默认。
 */
@Service
public class PermissionStore {

    private final JdbcTemplate jdbc;
    private final Map<String, Set<String>> cache = new ConcurrentHashMap<>();
    private volatile boolean loaded = false;

    public PermissionStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Set<String> of(String role) {
        ensureLoaded();
        if ("admin".equals(role)) return allPermissionKeys();
        return cache.getOrDefault(role, Set.of());
    }

    private Set<String> allPermissionKeys() {
        Set<String> keys = new LinkedHashSet<>();
        for (Permissions.Def def : Permissions.DEFS) keys.add(def.key());
        return keys;
    }

    public boolean has(String role, String permission) {
        return of(role).contains(permission);
    }

    public List<Map<String, Object>> roles() {
        ensureLoaded();
        List<Map<String, Object>> list = new ArrayList<>();
        for (Permissions.RoleDef role : Permissions.roles().values()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("key", role.key());
            item.put("label", role.label());
            item.put("permissions", new LinkedHashSet<>(of(role.key())));
            list.add(item);
        }
        return list;
    }

    public List<Permissions.Def> permissions() {
        return Permissions.DEFS;
    }

    public synchronized void updateRole(String role, Set<String> permissions) {
        ensureLoaded();
        if (!Permissions.roles().containsKey(role)) {
            throw new IllegalArgumentException("角色不存在");
        }
        if ("admin".equals(role)) {
            throw new IllegalArgumentException("管理员是超级管理员，固定拥有全部权限，不能修改");
        }
        Set<String> valid = new LinkedHashSet<>();
        for (Permissions.Def def : Permissions.DEFS) valid.add(def.key());
        Set<String> next = new LinkedHashSet<>();
        for (String permission : permissions) {
            if (valid.contains(permission)) next.add(permission);
        }
        if ("admin".equals(role)
                && (!next.contains(Permissions.PERMISSION_MANAGE)
                || !next.contains(Permissions.PERMISSION_VIEW)
                || !next.contains(Permissions.WORKBENCH_VIEW))) {
            throw new IllegalArgumentException("管理员必须保留工作台、系统设置查看和管理权限");
        }
        jdbc.update("DELETE FROM role_permission WHERE role_key=?", role);
        for (String permission : next) {
            jdbc.update("INSERT INTO role_permission(role_key,permission_key) VALUES (?,?)", role, permission);
        }
        cache.put(role, Set.copyOf(next));
    }

    public synchronized void resetDefaults() {
        ensureLoaded();
        jdbc.update("DELETE FROM role_permission");
        seedDefaults();
        loadCache();
    }

    private void ensureLoaded() {
        if (loaded) return;
        synchronized (this) {
            if (loaded) return;
            seedDefinitions();
            Integer marker = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM app_setting WHERE setting_key='rbac.seeded'", Integer.class);
            if (marker == null || marker == 0) {
                seedDefaults();
                jdbc.update("""
                        MERGE INTO app_setting(setting_key,setting_value,updated_at)
                        KEY(setting_key) VALUES ('rbac.seeded','1',CURRENT_TIMESTAMP)
                        """);
            }
            loadCache();
            loaded = true;
        }
    }

    private void seedDefinitions() {
        for (Permissions.RoleDef role : Permissions.roles().values()) {
            jdbc.update("""
                    MERGE INTO app_role(role_key,role_label,enabled,updated_at)
                    KEY(role_key) VALUES (?,?,TRUE,CURRENT_TIMESTAMP)
                    """, role.key(), role.label());
        }
        int order = 0;
        for (Permissions.Def def : Permissions.DEFS) {
            jdbc.update("""
                    MERGE INTO app_permission(permission_key,label,group_name,sort_order)
                    KEY(permission_key) VALUES (?,?,?,?)
                    """, def.key(), def.label(), def.group(), order++);
        }
    }

    private void seedDefaults() {
        for (Permissions.RoleDef role : Permissions.roles().values()) {
            for (String permission : role.permissions()) {
                jdbc.update("""
                        MERGE INTO role_permission(role_key,permission_key)
                        KEY(role_key,permission_key) VALUES (?,?)
                        """, role.key(), permission);
            }
        }
    }

    private void loadCache() {
        cache.clear();
        for (Permissions.RoleDef role : Permissions.roles().values()) {
            cache.put(role.key(), new LinkedHashSet<>());
        }
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT role_key AS roleKey, permission_key AS permissionKey FROM role_permission");
        for (Map<String, Object> row : rows) {
            String role = String.valueOf(row.get("roleKey"));
            String permission = String.valueOf(row.get("permissionKey"));
            cache.computeIfAbsent(role, key -> new LinkedHashSet<>()).add(permission);
        }
    }
}
