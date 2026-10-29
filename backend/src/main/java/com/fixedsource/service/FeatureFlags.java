package com.fixedsource.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 功能开关：存 app_setting，设置页修改后后端立即生效。
 */
@Service
public class FeatureFlags {

    private static final Map<String, Boolean> DEFAULTS = new LinkedHashMap<>();

    static {
        DEFAULTS.put("jevAssist", true);
        DEFAULTS.put("jevAutoRoute", true);
    }

    private final JdbcTemplate jdbc;

    public FeatureFlags(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean enabled(String key) {
        Boolean fallback = DEFAULTS.get(key);
        if (fallback == null) return false;
        try {
            String value = jdbc.queryForObject(
                    "SELECT setting_value FROM app_setting WHERE setting_key=?",
                    String.class, "feature." + key);
            if (value != null) return Boolean.parseBoolean(value);
        } catch (Exception ignored) {
        }
        return fallback;
    }

    public boolean jevAssist() {
        return enabled("jevAssist");
    }

    public boolean jevAutoRoute() {
        return enabled("jevAutoRoute");
    }

    public Map<String, Boolean> all() {
        Map<String, Boolean> result = new LinkedHashMap<>();
        for (String key : DEFAULTS.keySet()) result.put(key, enabled(key));
        return result;
    }

    public Map<String, Boolean> update(Map<String, Object> body) {
        for (String key : DEFAULTS.keySet()) {
            Object raw = body.get(key);
            if (raw == null) continue;
            boolean value = raw instanceof Boolean bool ? bool : Boolean.parseBoolean(String.valueOf(raw));
            jdbc.update("""
                    MERGE INTO app_setting(setting_key,setting_value,updated_at)
                    KEY(setting_key) VALUES (?,?,CURRENT_TIMESTAMP)
                    """, "feature." + key, String.valueOf(value));
        }
        return all();
    }
}
