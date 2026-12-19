package com.novastack.promptpulse.repository;

import com.novastack.promptpulse.model.UsageLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;

public interface UsageLogRepository extends JpaRepository<UsageLog, Long> {

    @Query("""
        SELECT COALESCE(SUM(u.inputTokens + u.outputTokens), 0)
        FROM UsageLog u
        WHERE u.engineer.id = :engineerId
          AND u.usedAt >= :startOfMonth
          AND u.usedAt < :startOfNextMonth
        """)
    Long sumMonthlyTokensByEngineerId(
            @Param("engineerId") Long engineerId,
            @Param("startOfMonth") LocalDateTime startOfMonth,
            @Param("startOfNextMonth") LocalDateTime startOfNextMonth
    );
}