package com.novastack.promptpulse.controller;

import com.novastack.promptpulse.dto.EngineerResponse;
import com.novastack.promptpulse.dto.QuotaResponse;
import com.novastack.promptpulse.service.EngineerService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/engineers")
public class EngineerController {

    private final EngineerService engineerService;

    public EngineerController(EngineerService engineerService) {
        this.engineerService = engineerService;
    }

    @GetMapping
    public List<EngineerResponse> getAllEngineers() {
        return engineerService.getAllEngineers();
    }

    @GetMapping("/{id}/quota")
    public ResponseEntity<QuotaResponse> getEngineerQuota(@PathVariable Long id) {
        return ResponseEntity.ok(engineerService.getEngineerQuota(id));
    }
}