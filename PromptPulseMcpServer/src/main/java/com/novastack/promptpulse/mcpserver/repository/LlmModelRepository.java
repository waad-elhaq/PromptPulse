package com.novastack.promptpulse.mcpserver.repository;

import com.novastack.promptpulse.mcpserver.model.LlmModel;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface LlmModelRepository extends JpaRepository<LlmModel, Long> {

    List<LlmModel> findAllByOrderByIdAsc();

    Optional<LlmModel> findFirstByProviderIgnoreCaseAndModelNameIgnoreCase(String provider, String modelName);

    Optional<LlmModel> findFirstByModelNameIgnoreCase(String modelName);

    Optional<LlmModel> findFirstByActiveTrueOrderByIdAsc();

    Optional<LlmModel> findFirstByOrderByIdAsc();

    @Modifying
    @Query(value = "DELETE FROM engineer_models WHERE model_id = :modelId", nativeQuery = true)
    int deleteEngineerLinksByModelId(@Param("modelId") Long modelId);
}
