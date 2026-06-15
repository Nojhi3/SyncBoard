package com.syncboard.gateway.websocket;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.*;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.AbstractWebSocketHandler;

import java.net.URI;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class GatewayWebSocketProxyHandler extends AbstractWebSocketHandler {

    private final List<String> wsBackendInstances;
    private final AtomicInteger roundRobinCounter = new AtomicInteger(0);
    private final StandardWebSocketClient wsClient = new StandardWebSocketClient();

    // Map: Gateway Client Session ID -> Backend WebSocket Session
    private final Map<String, WebSocketSession> clientToBackendSessions = new ConcurrentHashMap<>();
    // Map: Backend WebSocket Session ID -> Gateway Client Session
    private final Map<String, WebSocketSession> backendToClientSessions = new ConcurrentHashMap<>();

    public GatewayWebSocketProxyHandler(@Value("${gateway.backend.instances}") String instancesStr) {
        String wsInstances = instancesStr.replace("http://", "ws://").replace("https://", "wss://");
        this.wsBackendInstances = Arrays.asList(wsInstances.split(","));
    }

    private String getNextWsBackendUrl() {
        int index = Math.abs(roundRobinCounter.getAndIncrement() % wsBackendInstances.size());
        return wsBackendInstances.get(index);
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession clientSession) throws Exception {
        String backendBaseUrl = getNextWsBackendUrl();
        String path = clientSession.getUri().getPath();
        String query = clientSession.getUri().getQuery();
        String targetUrl = backendBaseUrl + path + (query != null ? "?" + query : "");

        wsClient.execute(new WebSocketHandler() {
            @Override
            public void afterConnectionEstablished(WebSocketSession backendSession) throws Exception {
                clientToBackendSessions.put(clientSession.getId(), backendSession);
                backendToClientSessions.put(backendSession.getId(), clientSession);
            }

            @Override
            public void handleMessage(WebSocketSession backendSession, WebSocketMessage<?> message) throws Exception {
                WebSocketSession client = backendToClientSessions.get(backendSession.getId());
                if (client != null && client.isOpen()) {
                    client.sendMessage(message);
                }
            }

            @Override
            public void handleTransportError(WebSocketSession backendSession, Throwable exception) throws Exception {
                backendSession.close();
            }

            @Override
            public void afterConnectionClosed(WebSocketSession backendSession, CloseStatus closeStatus) throws Exception {
                backendToClientSessions.remove(backendSession.getId());
                if (clientSession.isOpen()) {
                    clientSession.close(closeStatus);
                }
            }

            @Override
            public boolean supportsPartialMessages() {
                return false;
            }
        }, targetUrl);
    }

    @Override
    protected void handleTextMessage(WebSocketSession clientSession, TextMessage message) throws Exception {
        WebSocketSession backendSession = clientToBackendSessions.get(clientSession.getId());
        if (backendSession != null && backendSession.isOpen()) {
            backendSession.sendMessage(message);
        }
    }

    @Override
    protected void handleBinaryMessage(WebSocketSession clientSession, BinaryMessage message) throws Exception {
        WebSocketSession backendSession = clientToBackendSessions.get(clientSession.getId());
        if (backendSession != null && backendSession.isOpen()) {
            backendSession.sendMessage(message);
        }
    }

    @Override
    public void handleTransportError(WebSocketSession clientSession, Throwable exception) throws Exception {
        clientSession.close();
    }

    @Override
    public void afterConnectionClosed(WebSocketSession clientSession, CloseStatus status) throws Exception {
        WebSocketSession backendSession = clientToBackendSessions.remove(clientSession.getId());
        if (backendSession != null && backendSession.isOpen()) {
            backendSession.close(status);
        }
    }
}
