package com.fixedsource;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fixedsource.service.JevService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class JevServiceTest {

    private static final String DECISION = """
            {
              "ok": true, "engine": "llm", "calibrated": false, "fellBack": false,
              "latencyMs": 1200, "threshold": 0.8,
              "results": [
                {"questionId": "q_risk", "type": "noul", "confidence": 0.82, "routing": "auto",
                 "noul": {"probability": 0.88, "verdict": "true"}},
                {"questionId": "q_action", "type": "choice", "confidence": 0.8, "routing": "auto",
                 "choice": {"selectedId": "onsite", "selectedLabel": "转办现场核查",
                   "probabilities": [
                     {"id": "onsite", "label": "转办现场核查", "probability": 0.8},
                     {"id": "evidence", "label": "补充材料后再研判", "probability": 0.15},
                     {"id": "invalid", "label": "判定数据无效并关闭", "probability": 0.05}]}},
                {"questionId": "q_level", "type": "score", "confidence": 0.75, "routing": "review",
                 "score": {"value": 3, "label": "较高", "min": 0, "max": 4,
                   "probabilities": [
                     {"value": 0, "label": "低", "probability": 0.01},
                     {"value": 1, "label": "较低", "probability": 0.04},
                     {"value": 2, "label": "中等", "probability": 0.2},
                     {"value": 3, "label": "较高", "probability": 0.6},
                     {"value": 4, "label": "高", "probability": 0.15}]}}
              ]
            }
            """;

    @Test
    void shapesDecisionIntoRiskActionAndLevel() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        JevService service = new JevService(builder.baseUrl("http://jev.test").build(),
                new ObjectMapper(), true, "auto", 0.8);
        server.expect(requestTo("http://jev.test/api/decide"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess(DECISION, MediaType.APPLICATION_JSON));

        Map<String, Object> out = service.assess("企业：A；污染物：SO2");

        assertThat(out.get("engine")).isEqualTo("llm");
        assertThat(out.get("routing")).isEqualTo("review");
        assertThat(out.get("autoCount")).isEqualTo(2);
        assertThat(out.get("reviewCount")).isEqualTo(1);
        assertThat(risk(out).get("probability")).isEqualTo(0.88);
        assertThat(action(out).get("selectedLabel")).isEqualTo("转办现场核查");
        assertThat(level(out).get("value")).isEqualTo(3);
        server.verify();
    }

    @Test
    void marksUnavailableWhenServiceFails() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        JevService service = new JevService(builder.baseUrl("http://jev.test").build(),
                new ObjectMapper(), true, "auto", 0.8);
        server.expect(requestTo("http://jev.test/api/decide")).andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));

        Map<String, Object> out = service.assess("企业：A");

        assertThat(out.get("engine")).isEqualTo("unavailable");
        assertThat(out.get("fellBack")).isEqualTo(true);
        assertThat(out.get("fallbackReason")).asString().contains("JEV");
    }

    @Test
    void disabledServiceSkipsHttpCall() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        JevService service = new JevService(builder.baseUrl("http://jev.test").build(),
                new ObjectMapper(), false, "auto", 0.8);

        Map<String, Object> out = service.assess("企业：A");

        assertThat(out.get("engine")).isEqualTo("unavailable");
        assertThat(out.get("fallbackReason")).isEqualTo("JEV 未启用");
        server.verify();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> risk(Map<String, Object> out) {
        return (Map<String, Object>) out.get("risk");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> action(Map<String, Object> out) {
        return (Map<String, Object>) out.get("action");
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> level(Map<String, Object> out) {
        return (Map<String, Object>) out.get("level");
    }
}
