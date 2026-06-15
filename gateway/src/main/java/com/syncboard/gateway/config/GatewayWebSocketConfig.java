package com.syncboard.gateway.config;

import com.syncboard.gateway.websocket.GatewayWebSocketProxyHandler;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class GatewayWebSocketConfig implements WebSocketConfigurer {

    private final GatewayWebSocketProxyHandler proxyHandler;

    public GatewayWebSocketConfig(GatewayWebSocketProxyHandler proxyHandler) {
        this.proxyHandler = proxyHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(proxyHandler, "/ws-syncboard/**")
                .setAllowedOriginPatterns("*");
    }
}
