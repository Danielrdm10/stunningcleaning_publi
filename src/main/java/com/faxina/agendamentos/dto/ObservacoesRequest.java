package com.faxina.agendamentos.dto;

import jakarta.validation.constraints.Size;

public record ObservacoesRequest(@Size(max = 1000) String observacoes) {
}
