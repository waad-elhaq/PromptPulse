package com.novastack.promptpulse.service;

import com.novastack.promptpulse.dto.EngineerResponse;
import com.novastack.promptpulse.dto.QuotaResponse;
import com.novastack.promptpulse.exception.ResourceNotFoundException;
import com.novastack.promptpulse.model.Engineer;
import com.novastack.promptpulse.repository.EngineerRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class EngineerService {

    private final EngineerRepository engineerRepository;
    private final UsageService usageService;

    public EngineerService(EngineerRepository engineerRepository, UsageService usageService) {
        this.engineerRepository = engineerRepository;
        this.usageService = usageService;
    }

    public List<EngineerResponse> getAllEngineers() {
        return engineerRepository.findAll().stream()
                .map(e -> new EngineerResponse(
                        e.getId(),
                        e.getFullName(),
                        e.getTeam(),
                        e.getMonthlyTokenLimit(),
                        e.isActive()
                ))
                .toList();
    }

    public QuotaResponse getEngineerQuota(Long engineerId) {
        Engineer engineer = engineerRepository.findById(engineerId)
                .orElseThrow(() -> new ResourceNotFoundException("Ingénieur introuvable avec l'id : " + engineerId));

        long consumed = usageService.getCurrentMonthConsumedTokens(engineerId);
        long limit = engineer.getMonthlyTokenLimit();
        long remaining = limit - consumed;
        double percentage = limit > 0 ? (consumed * 100.0) / limit : 0.0;

        String status;
        if (percentage >= 100.0) {
            status = "Quota reached";
        } else if (percentage >= 80.0) {
            status = "Near limit";
        } else {
            status = "Normal";
        }

        return new QuotaResponse(
                engineer.getId(),
                engineer.getFullName(),
                consumed,
                limit,
                remaining,
                percentage,
                status
        );
    }
}