package com.syncboard.backend.service;

import com.syncboard.backend.model.Board;
import com.syncboard.backend.repository.BoardRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class BoardService {

    private final BoardRepository boardRepository;

    @Transactional(readOnly = true)
    public Board getBoardByRoomId(UUID roomId) {
        return boardRepository.findByRoomId(roomId)
                .orElseThrow(() -> new RuntimeException("Board not found for room ID: " + roomId));
    }

    @Transactional
    public Board saveBoardData(UUID roomId, String boardData) {
        Board board = boardRepository.findByRoomId(roomId)
                .orElseThrow(() -> new RuntimeException("Board not found for room ID: " + roomId));
        board.setBoardData(boardData);
        return boardRepository.save(board);
    }
}
