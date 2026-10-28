package com.fixedsource.controller;

import com.fixedsource.service.JevEvaluationService;
import com.fixedsource.service.JevSettings;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class JevEvaluationController {

    private final JevEvaluationService evaluationService;
    private final JevSettings settings;

    public JevEvaluationController(JevEvaluationService evaluationService, JevSettings settings) {
        this.evaluationService = evaluationService;
        this.settings = settings;
    }

    @GetMapping("/api/jev/evaluation")
    public Map<String, Object> evaluation() {
        return evaluationService.evaluate();
    }

    @PostMapping("/api/jev/evaluation/apply")
    public Map<String, Object> apply(@RequestBody Map<String, Object> body) {
        Object raw = body.get("threshold");
        double threshold = raw instanceof Number number ? number.doubleValue() : 0.8;
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("threshold", settings.applyThreshold(threshold));
        result.put("message", "阈值已应用，后续 JEV 研判立即生效");
        return result;
    }
}
