package com.faxina.agendamentos.dto;

import com.faxina.agendamentos.domain.Recorrencia;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;

public record AgendamentoRequest(
        Long clienteId,
        Long diaristaId,
        @NotBlank @Size(max = 255) String servico,
        @NotNull @DecimalMin("0.00") BigDecimal valor,
        @Valid @NotNull EnderecoRequest endereco,
        @NotNull LocalDateTime dataHora,
        @Size(max = 1000) String observacoes,
        String grupoAgendamentoId,
        Boolean aplicarValorATodosDoCliente,
        /** Only read when a booking is created; an edit leaves the series' recurrence as it was. */
        Recorrencia recorrencia
) {
}
