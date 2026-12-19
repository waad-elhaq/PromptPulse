package com.novastack.promptpulse.service;

import com.novastack.promptpulse.dto.UsageRequest;
import com.novastack.promptpulse.dto.UsageResponse;
import com.novastack.promptpulse.exception.ResourceNotFoundException;
import com.novastack.promptpulse.model.Engineer;
import com.novastack.promptpulse.model.LlmModel;
import com.novastack.promptpulse.model.UsageLog;
import com.novastack.promptpulse.repository.EngineerRepository;
import com.novastack.promptpulse.repository.LlmModelRepository;
import com.novastack.promptpulse.repository.UsageLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

@Service
public class UsageService {

    private final UsageLogRepository usageLogRepository;
    private final EngineerRepository engineerRepository;
    private final LlmModelRepository llmModelRepository;

    public UsageService(
            UsageLogRepository usageLogRepository,
            EngineerRepository engineerRepository,
            LlmModelRepository llmModelRepository) {
        this.usageLogRepository = usageLogRepository;
        this.engineerRepository = engineerRepository;
        this.llmModelRepository = llmModelRepository;
    }

    public List<UsageResponse> getAllUsages() {
        return usageLogRepository.findAll().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public UsageResponse recordUsage(UsageRequest request) {
        if (request == null
                || request.engineerId() == null
                || request.modelId() == null
                || request.inputTokens() == null
                || request.outputTokens() == null
                || request.inputTokens() < 0
                || request.outputTokens() < 0
                || request.purpose() == null
                || request.purpose().isBlank()) {
            throw new IllegalArgumentException("Données d'utilisation invalides ou tokens négatifs.");
        }

        Engineer engineer = engineerRepository.findById(request.engineerId())
                .orElseThrow(() -> new ResourceNotFoundException("Ingénieur introuvable avec l'id : " + request.engineerId()));

        if (!engineer.isActive()) {
            throw new IllegalArgumentException("L'ingénieur '" + engineer.getFullName() + "' n'est pas actif.");
        }

        LlmModel model = llmModelRepository.findById(request.modelId())
                .orElseThrow(() -> new ResourceNotFoundException("Modèle introuvable avec l'id : " + request.modelId()));

        if (!model.isActive()) {
            throw new IllegalArgumentException("Le modèle '" + model.getModelName() + "' n'est pas actif.");
        }

        UsageLog saved = usageLogRepository.save(new UsageLog(
                engineer,
                model,
                request.inputTokens(),
                request.outputTokens(),
                request.purpose().trim(),
                LocalDateTime.now()
        ));

        return toResponse(saved);
    }

    public long getCurrentMonthConsumedTokens(Long engineerId) {
        LocalDate firstDayCurrentMonth = LocalDate.now().withDayOfMonth(1);
        LocalDateTime startOfMonth = firstDayCurrentMonth.atStartOfDay();
        LocalDateTime startOfNextMonth = firstDayCurrentMonth.plusMonths(1).atTime(LocalTime.MIDNIGHT);

        Long total = usageLogRepository.sumMonthlyTokensByEngineerId(engineerId, startOfMonth, startOfNextMonth);
        return total != null ? total : 0L;
    }

    private UsageResponse toResponse(UsageLog log) {
        int in = log.getInputTokens();
        int out = log.getOutputTokens();
        return new UsageResponse(
                log.getId(),
                log.getEngineer().getId(),
                log.getEngineer().getFullName(),
                log.getModel().getId(),
                log.getModel().getModelName(),
                in,
                out,
                in + out,
                log.getPurpose(),
                log.getUsedAt()
        );
    }
}