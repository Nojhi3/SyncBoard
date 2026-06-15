package com.syncboard.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RoomHistoryDto {
    private UUID roomId;
    private String roomCode;
    private LocalDateTime joinedAt;
    private LocalDateTime leftAt;
}
