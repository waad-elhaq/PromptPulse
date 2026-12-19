package com.novastack.promptpulse.mcpserver.repository;

import com.novastack.promptpulse.mcpserver.model.UsageLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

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

    @Query("""
            SELECT u
            FROM UsageLog u
            WHERE u.engineer.id = :engineerId
              AND u.usedAt >= :startOfMonth
              AND u.usedAt < :startOfNextMonth
            ORDER BY u.usedAt DESC, u.id DESC
            """)
    List<UsageLog> findMonthlyByEngineerId(
            @Param("engineerId") Long engineerId,
            @Param("startOfMonth") LocalDateTime startOfMonth,
            @Param("startOfNextMonth") LocalDateTime startOfNextMonth
    );

    @Modifying
    @Query("DELETE FROM UsageLog u WHERE u.engineer.id = :engineerId")
    int deleteByEngineerId(@Param("engineerId") Long engineerId);

    @Modifying
    @Query("DELETE FROM UsageLog u WHERE u.model.id = :modelId")
    int deleteByModelId(@Param("modelId") Long modelId);
}
