package com.fixedsource.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 调用 JEV 决策试验台（jev/），把线索上下文转成 Noul / Choice / Score 三题，
 * 返回概率、置信度与自动/人工复核分流。服务不可用时返回降级标记，不阻断研判。
 */
@Service
public class JevService {

    private static final Logger log = LoggerFactory.getLogger(JevService.class);

    private final RestClient client;
    private final ObjectMapper objectMapper;
    private final boolean enabled;
    private final String engine;
    private final double threshold;
    private final JevSettings settings;
    private final FeatureFlags flags;

    @Autowired
    public JevService(RestClient.Builder builder, ObjectMapper objectMapper,
                      @Value("${app.jev.enabled:true}") boolean enabled,
                      @Value("${app.jev.base-url:http://127.0.0.1:5178}") String baseUrl,
                      @Value("${app.jev.engine:auto}") String engine,
                      @Value("${app.jev.threshold:0.8}") double threshold,
                      @Value("${app.jev.timeout-ms:10000}") int timeoutMs,
                      JevSettings settings, FeatureFlags flags) {
        this(buildClient(builder, baseUrl, timeoutMs), objectMapper, enabled, engine, threshold, settings, flags);
    }

    public JevService(RestClient client, ObjectMapper objectMapper, boolean enabled, String engine, double threshold) {
        this(client, objectMapper, enabled, engine, threshold, null, null);
    }

    public JevService(RestClient client, ObjectMapper objectMapper, boolean enabled, String engine,
                      double threshold, JevSettings settings) {
        this(client, objectMapper, enabled, engine, threshold, settings, null);
    }

    public JevService(RestClient client, ObjectMapper objectMapper, boolean enabled, String engine,
                      double threshold, JevSettings settings, FeatureFlags flags) {
        this.client = client;
        this.objectMapper = objectMapper;
        this.enabled = enabled;
        this.engine = engine;
        this.threshold = threshold;
        this.settings = settings;
        this.flags = flags;
    }

    private static RestClient buildClient(RestClient.Builder builder, String baseUrl, int timeoutMs) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Math.min(timeoutMs, 3000));
        factory.setReadTimeout(timeoutMs);
        return builder.baseUrl(baseUrl).requestFactory(factory).build();
    }

    public Map<String, Object> assess(String state) {
        return assess(state, null);
    }

    public Map<String, Object> assess(String state, String engineOverride) {
        if (!enabled) return unavailable("JEV 未启用");
        if (flags != null && !flags.jevAssist()) {
            return unavailable("JEV 辅助判断已在系统设置中关闭");
        }
        try {
            String effectiveEngine = engineOverride == null || engineOverride.isBlank() ? engine : engineOverride;
            double effectiveThreshold = settings == null ? threshold : settings.threshold();
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("state", state);
            body.put("engine", effectiveEngine);
            body.put("threshold", effectiveThreshold);
            body.put("questions", questions());

            String raw = client.post()
                    .uri("/api/decide")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            Map<String, Object> result = shape(objectMapper.readTree(raw));
            if (flags != null && !flags.jevAutoRoute()) {
                result.put("routing", "review");
                result.put("autoRouteDisabled", true);
                for (String key : new String[]{"risk", "action", "level"}) {
                    Object value = result.get(key);
                    if (value instanceof Map<?, ?> map) {
                        @SuppressWarnings("unchecked")
                        Map<String, Object> item = (Map<String, Object>) map;
                        item.put("routing", "review");
                    }
                }
            }
            return result;
        } catch (Exception e) {
            log.warn("JEV decide failed: {}", e.getMessage());
            return unavailable("JEV 不可用：" + e.getMessage());
        }
    }

    private List<Map<String, Object>> questions() {
        List<Map<String, Object>> questions = new ArrayList<>();
        questions.add(Map.of(
                "id", "q_risk",
                "type", "noul",
                "prompt", "规则触发值超过阈值、标准限值，污染物监测点有证据，线索是否存在异常并需要现场核查"
        ));
        questions.add(Map.of(
                "id", "q_action",
                "type", "choice",
                "prompt", "推荐处置方式",
                "options", List.of(
                        Map.of("id", "onsite", "label", "转办现场核查"),
                        Map.of("id", "evidence", "label", "补充材料后再研判"),
                        Map.of("id", "invalid", "label", "判定数据无效并关闭")
                )
        ));
        questions.add(Map.of(
                "id", "q_level",
                "type", "score",
                "prompt", "风险等级",
                "scale", Map.of(
                        "min", 0,
                        "max", 4,
                        "step", 1,
                        "legend", List.of("低", "较低", "中等", "较高", "高")
                )
        ));
        return questions;
    }

    private Map<String, Object> shape(JsonNode root) {
        if (!root.path("ok").asBoolean(false)) {
            return unavailable(root.path("error").asText("JEV 返回失败"));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("engine", root.path("engine").asText());
        out.put("calibrated", root.path("calibrated").asBoolean(false));
        out.put("fellBack", root.path("fellBack").asBoolean(false));
        if (root.hasNonNull("fallbackReason")) out.put("fallbackReason", root.path("fallbackReason").asText());
        out.put("latencyMs", root.path("latencyMs").asInt());
        out.put("threshold", round(root.path("threshold").asDouble(threshold), 2));

        int auto = 0;
        int review = 0;
        for (JsonNode result : root.path("results")) {
            String type = result.path("type").asText();
            String routing = result.path("routing").asText("review");
            if ("auto".equals(routing)) auto++;
            else review++;
            switch (type) {
                case "noul" -> {
                    Map<String, Object> risk = new LinkedHashMap<>();
                    risk.put("probability", round(result.path("noul").path("probability").asDouble(0.5), 3));
                    risk.put("verdict", result.path("noul").path("verdict").asText("false"));
                    risk.put("confidence", round(result.path("confidence").asDouble(0), 3));
                    risk.put("routing", routing);
                    out.put("risk", risk);
                }
                case "choice" -> {
                    Map<String, Object> action = new LinkedHashMap<>();
                    action.put("selectedId", result.path("choice").path("selectedId").asText());
                    action.put("selectedLabel", result.path("choice").path("selectedLabel").asText());
                    action.put("confidence", round(result.path("confidence").asDouble(0), 3));
                    action.put("routing", routing);
                    action.put("probabilities", probabilities(result.path("choice").path("probabilities"), false));
                    out.put("action", action);
                }
                case "score" -> {
                    Map<String, Object> level = new LinkedHashMap<>();
                    level.put("value", result.path("score").path("value").asInt());
                    level.put("label", result.path("score").path("label").asText());
                    level.put("min", result.path("score").path("min").asInt());
                    level.put("max", result.path("score").path("max").asInt());
                    level.put("confidence", round(result.path("confidence").asDouble(0), 3));
                    level.put("routing", routing);
                    level.put("probabilities", probabilities(result.path("score").path("probabilities"), true));
                    out.put("level", level);
                }
                default -> { }
            }
        }
        out.put("autoCount", auto);
        out.put("reviewCount", review);
        out.put("routing", auto > 0 && review == 0 ? "auto" : "review");
        return out;
    }

    private List<Map<String, Object>> probabilities(JsonNode nodes, boolean withValue) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (JsonNode node : nodes) {
            Map<String, Object> item = new LinkedHashMap<>();
            if (withValue) item.put("value", node.path("value").asInt());
            item.put("label", node.path("label").asText());
            item.put("probability", round(node.path("probability").asDouble(0), 3));
            list.add(item);
        }
        return list;
    }

    private Map<String, Object> unavailable(String reason) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("engine", "unavailable");
        out.put("calibrated", false);
        out.put("fellBack", true);
        out.put("fallbackReason", reason);
        return out;
    }

    private double round(double value, int digits) {
        double scale = Math.pow(10, digits);
        return Math.round(value * scale) / scale;
    }
}
