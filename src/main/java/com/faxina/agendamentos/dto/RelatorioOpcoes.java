package com.faxina.agendamentos.dto;

import java.math.BigDecimal;

/**
 * What the person generating an employee report chose: the share, a flat amount to take off the
 * total with the reason it is being taken off, a flat amount to add to it with the reason it is
 * being added, and whether service addresses are printed.
 */
public record RelatorioOpcoes(
        BigDecimal percentual,
        BigDecimal custoFixo,
        String descricaoCusto,
        BigDecimal creditoFixo,
        String descricaoCredito,
        boolean incluirEnderecos
) {
}
