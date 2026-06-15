package com.syncboard.backend.repository;

import com.syncboard.backend.model.RoomHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoomHistoryRepository extends JpaRepository<RoomHistory, UUID> {
    List<RoomHistory> findByUserIdOrderByJoinedAtDesc(UUID userId);
    Optional<RoomHistory> findFirstByUserIdAndRoomIdAndLeftAtIsNullOrderByJoinedAtDesc(UUID userId, UUID roomId);
}
