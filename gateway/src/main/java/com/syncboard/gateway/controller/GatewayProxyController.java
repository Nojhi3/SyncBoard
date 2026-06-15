package com.syncboard.gateway.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.util.StreamUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

@RestController
@CrossOrigin(origins = "http://localhost:5173", allowCredentials = "true")
public class GatewayProxyController {

    private final List<String> backendInstances;
    private final AtomicInteger roundRobinCounter = new AtomicInteger(0);
    private final RestClient restClient = RestClient.create();

    public GatewayProxyController(@Value("${gateway.backend.instances}") String instancesStr) {
        this.backendInstances = Arrays.asList(instancesStr.split(","));
    }

    private String getNextBackendUrl() {
        int index = Math.abs(roundRobinCounter.getAndIncrement() % backendInstances.size());
        return backendInstances.get(index);
    }

    @RequestMapping(value = {"/api/**", "/ws-syncboard/info/**"}, method = {
            RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT, RequestMethod.DELETE, RequestMethod.OPTIONS
    })
    public ResponseEntity<byte[]> proxyRequest(HttpServletRequest request, @RequestBody(required = false) byte[] body) throws URISyntaxException, IOException {
        String backendBaseUrl = getNextBackendUrl();
        String path = request.getRequestURI();
        String queryString = request.getQueryString();
        String fullUrl = backendBaseUrl + path + (queryString != null ? "?" + queryString : "");

        HttpMethod method = HttpMethod.valueOf(request.getMethod());

        // Copy request headers
        HttpHeaders headers = new HttpHeaders();
        Enumeration<String> headerNames = request.getHeaderNames();
        while (headerNames.hasMoreElements()) {
            String headerName = headerNames.nextElement();
            // Skip host header to let the target server resolve host correctly
            if ("host".equalsIgnoreCase(headerName)) {
                continue;
            }
            headers.add(headerName, request.getHeader(headerName));
        }

        // Send request using RestClient
        RestClient.RequestHeadersSpec<?> requestSpec;
        if (body != null && body.length > 0) {
            requestSpec = restClient.method(method)
                    .uri(new URI(fullUrl))
                    .headers(httpHeaders -> httpHeaders.putAll(headers))
                    .body(body);
        } else {
            requestSpec = restClient.method(method)
                    .uri(new URI(fullUrl))
                    .headers(httpHeaders -> httpHeaders.putAll(headers));
        }

        return requestSpec.exchange((clientRequest, clientResponse) -> {
            byte[] responseBody = StreamUtils.copyToByteArray(clientResponse.getBody());
            HttpHeaders responseHeaders = new HttpHeaders();
            // Copy all headers EXCEPT Access-Control headers to let the Gateway's @CrossOrigin manage CORS headers
            clientResponse.getHeaders().forEach((headerName, headerValues) -> {
                if (!headerName.toLowerCase().startsWith("access-control-")) {
                    responseHeaders.put(headerName, headerValues);
                }
            });
            return new ResponseEntity<>(responseBody, responseHeaders, clientResponse.getStatusCode());
        });
    }
}
