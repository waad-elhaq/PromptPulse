package com.novastack.promptpulse.controller;

import com.novastack.promptpulse.dto.UsageRequest;
import com.novastack.promptpulse.dto.UsageResponse;
import com.novastack.promptpulse.service.UsageService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/usages")
public class UsageController {

    private final UsageService usageService;

    public UsageController(UsageService usageService) {
        this.usageService = usageService;
    }

    @GetMapping
    public List<UsageResponse> getAllUsages() {
        return usageService.getAllUsages();
    }

    @PostMapping
    public ResponseEntity<UsageResponse> createUsage(@RequestBody UsageRequest request) {
        UsageResponse created = usageService.recordUsage(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}