package com.faxina.agendamentos.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RelatorioDiaristaResponse(
        RelatorioDiaristaPerfil employee,
        LocalDate inicio,
        LocalDate fim,
        BigDecimal percentual,
        List<RelatorioDiaristaItem> itens,
        long quantidade,
        BigDecimal totalBruto,
        BigDecimal totalRepasse,
        BigDecimal custoFixo,
        String descricaoCusto,
        BigDecimal creditoFixo,
        String descricaoCredito,
        BigDecimal totalLiquido,
        boolean incluirEnderecos
) {
}
