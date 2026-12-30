package com.faxina.agendamentos.security;

import com.faxina.agendamentos.service.UsuarioLogService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.ContentCachingRequestWrapper;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final UsuarioDetailsService usuarioDetailsService;
    private final UsuarioLogService usuarioLogService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public JwtAuthenticationFilter(
            JwtService jwtService,
            UsuarioDetailsService usuarioDetailsService,
            UsuarioLogService usuarioLogService
    ) {
        this.jwtService = jwtService;
        this.usuarioDetailsService = usuarioDetailsService;
        this.usuarioLogService = usuarioLogService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getServletPath();
        return path.equals("/")
                || path.equals("/index.html")
                || path.equals("/styles.css")
                || path.equals("/app.js")
                || path.equals("/favicon.ico")
                || path.startsWith("/auth/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        ContentCachingRequestWrapper cachedRequest = new ContentCachingRequestWrapper(request);
        String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authorization == null || !authorization.startsWith("Bearer ")) {
            filterChain.doFilter(cachedRequest, response);
            return;
        }

        try {
            String token = authorization.substring(7);
            String email = jwtService.extractUsername(token);
            if (email != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                UserDetails userDetails = usuarioDetailsService.loadUserByUsername(email);
                if (jwtService.isValid(token, userDetails)) {
                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                            userDetails,
                            null,
                            userDetails.getAuthorities()
                    );
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            }
        } catch (JwtException | IllegalArgumentException exception) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Token invalido");
            return;
        }

        filterChain.doFilter(cachedRequest, response);
        registrarAcao(cachedRequest, response);
    }

    private void registrarAcao(HttpServletRequest request, HttpServletResponse response) {
        if (!request.getServletPath().startsWith("/api/")
                || "OPTIONS".equalsIgnoreCase(request.getMethod())
                || "GET".equalsIgnoreCase(request.getMethod())
                || response.getStatus() >= 400
                || request.getServletPath().matches("/api/usuarios/logs/\\d+")) {
            return;
        }
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof UsuarioDetails details)) {
            return;
        }
        usuarioLogService.registrar(details.getUsuario(), actionLabel(request));
    }

    private String actionLabel(HttpServletRequest request) {
        String path = request.getServletPath();
        String resource = resourceName(path);
        String target = targetId(path);
        String action = switch (request.getMethod()) {
            case "POST" -> "Created";
            case "PUT", "PATCH" -> "Updated";
            case "DELETE" -> "Deleted";
            default -> "Changed";
        };
        String details = request instanceof ContentCachingRequestWrapper cachedRequest
                ? requestDetails(cachedRequest)
                : "";
        return action + " " + resource + target + details;
    }

    private String resourceName(String path) {
        return path.replaceFirst("^/api/", "")
                .replaceAll("/\\d+.*$", "")
                .replace("-", " ");
    }

    private String targetId(String path) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("/(\\d+)").matcher(path);
        return matcher.find() ? " #" + matcher.group(1) : "";
    }

    private String requestDetails(ContentCachingRequestWrapper request) {
        byte[] content = request.getContentAsByteArray();
        if (content.length == 0 || "DELETE".equalsIgnoreCase(request.getMethod())) {
            return "";
        }
        try {
            JsonNode root = objectMapper.readTree(new String(content, StandardCharsets.UTF_8));
            List<String> details = new ArrayList<>();
            appendDetails("", root, details);
            return details.isEmpty() ? "" : ": " + String.join(", ", details);
        } catch (IOException exception) {
            return "";
        }
    }

    private void appendDetails(String prefix, JsonNode node, List<String> details) {
        if (details.size() >= 8 || node == null || node.isNull()) {
            return;
        }
        if (node.isObject()) {
            Iterator<Map.Entry<String, JsonNode>> fields = node.fields();
            while (fields.hasNext() && details.size() < 8) {
                Map.Entry<String, JsonNode> field = fields.next();
                String name = prefix.isBlank() ? field.getKey() : prefix + "." + field.getKey();
                appendDetails(name, field.getValue(), details);
            }
            return;
        }
        if (isSensitive(prefix)) {
            details.add(label(prefix) + "=******");
            return;
        }
        String value = node.isTextual() ? node.asText() : node.toString();
        if (value.length() > 60) {
            value = value.substring(0, 57) + "...";
        }
        details.add(label(prefix) + "=" + value);
    }

    private boolean isSensitive(String field) {
        String normalized = field.toLowerCase();
        return normalized.contains("senha") || normalized.contains("password");
    }

    private String label(String field) {
        return field.replace("perfil", "role")
                .replace("senha", "password")
                .replace("ativo", "status")
                .replace("nome", "name")
                .replace("descricao", "description")
                .replace("precoBase", "basePrice")
                .replace("duracaoMinutos", "durationMinutes")
                .replace("dataHora", "dateTime")
                .replace("observacoes", "notes");
    }
}
