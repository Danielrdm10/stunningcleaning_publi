package com.faxina.agendamentos.dto;

import com.faxina.agendamentos.domain.StatusAgendamento;
import jakarta.validation.constraints.NotNull;

public record AtualizarStatusRequest(@NotNull StatusAgendamento status) {
}
