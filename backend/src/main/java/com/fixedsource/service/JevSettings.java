package com.fixedsource.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * JEV 阈值配置：默认读配置，人工应用校准阈值后落库，后续研判立即生效。
 */
@Service
public class JevSettings {

    private final JdbcTemplate jdbc;
    private final double defaultThreshold;

    public JevSettings(JdbcTemplate jdbc, @Value("${app.jev.threshold:0.8}") double defaultThreshold) {
        this.jdbc = jdbc;
        this.defaultThreshold = defaultThreshold;
    }

    public double threshold() {
        try {
            Double value = jdbc.queryForObject(
                    "SELECT CAST(setting_value AS DOUBLE) FROM app_setting WHERE setting_key='jev.threshold'",
                    Double.class);
            if (value != null && value >= 0.5 && value <= 0.99) return value;
        } catch (Exception ignored) {
        }
        return defaultThreshold;
    }

    public double applyThreshold(double threshold) {
        double value = Math.round(Math.max(0.5, Math.min(0.99, threshold)) * 100) / 100.0;
        jdbc.update("""
                MERGE INTO app_setting(setting_key,setting_value,updated_at)
                KEY(setting_key) VALUES ('jev.threshold',?,CURRENT_TIMESTAMP)
                """, String.valueOf(value));
        return value;
    }
}
