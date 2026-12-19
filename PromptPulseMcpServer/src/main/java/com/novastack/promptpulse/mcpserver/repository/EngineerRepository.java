package com.novastack.promptpulse.mcpserver.repository;

import com.novastack.promptpulse.mcpserver.model.Engineer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface EngineerRepository extends JpaRepository<Engineer, Long> {
    Optional<Engineer> findByFullNameIgnoreCase(String fullName);

    List<Engineer> findAllByOrderByIdAsc();

    @Modifying
    @Query(value = "DELETE FROM engineer_models WHERE engineer_id = :engineerId", nativeQuery = true)
    int deleteModelLinksByEngineerId(@Param("engineerId") Long engineerId);
}
