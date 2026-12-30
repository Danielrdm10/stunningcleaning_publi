package com.faxina.agendamentos.controller;

import com.faxina.agendamentos.dto.RelatorioClienteResponse;
import com.faxina.agendamentos.dto.RelatorioDiaristaResponse;
import com.faxina.agendamentos.dto.RelatorioGestorResponse;
import com.faxina.agendamentos.dto.RelatorioOpcoes;
import com.faxina.agendamentos.service.RelatorioService;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/relatorios")
public class RelatorioController {

    private final RelatorioService relatorioService;

    public RelatorioController(RelatorioService relatorioService) {
        this.relatorioService = relatorioService;
    }

    /**
     * Administrators report on any employee and may override the share, deduct a fixed cost and add a fixed credit;
     * employees always get their own report at the standard share, whatever they send.
     */
    @GetMapping("/diarista")
    @PreAuthorize("hasAnyRole('ADMIN','DIARISTA')")
    public RelatorioDiaristaResponse diarista(
            @RequestParam(required = false) Long diaristaId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate inicio,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fim,
            @RequestParam(required = false) BigDecimal percentual,
            @RequestParam(required = false) BigDecimal custoFixo,
            @RequestParam(required = false) String descricaoCusto,
            @RequestParam(required = false) BigDecimal creditoFixo,
            @RequestParam(required = false) String descricaoCredito,
            @RequestParam(required = false, defaultValue = "true") boolean incluirEnderecos,
            Authentication authentication
    ) {
        RelatorioOpcoes opcoes = new RelatorioOpcoes(
                percentual, custoFixo, descricaoCusto, creditoFixo, descricaoCredito, incluirEnderecos);
        return relatorioService.gerar(diaristaId, inicio, fim, opcoes, authentication);
    }

    /** Everything the team performed in the period, for whoever runs the company. */
    @GetMapping("/gestor")
    @PreAuthorize("hasRole('ADMIN')")
    public RelatorioGestorResponse gestor(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate inicio,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fim,
            @RequestParam(required = false, defaultValue = "true") boolean incluirEnderecos
    ) {
        return relatorioService.gerarGestor(inicio, fim, incluirEnderecos);
    }

    /** Every service one customer received in the period, with what it was billed. */
    @GetMapping("/cliente")
    @PreAuthorize("hasRole('ADMIN')")
    public RelatorioClienteResponse cliente(
            @RequestParam(required = false) Long clienteId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate inicio,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fim,
            @RequestParam(required = false, defaultValue = "true") boolean incluirEnderecos
    ) {
        return relatorioService.gerarCliente(clienteId, inicio, fim, incluirEnderecos);
    }
}
