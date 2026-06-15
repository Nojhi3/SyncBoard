package com.syncboard.backend.repository;

import com.syncboard.backend.model.Board;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface BoardRepository extends JpaRepository<Board, UUID> {
    Optional<Board> findByRoomId(UUID roomId);
}
