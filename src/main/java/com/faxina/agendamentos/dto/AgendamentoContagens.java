package com.faxina.agendamentos.dto;

/**
 * Counts the screen used to work out from the full booking list, which it no longer loads.
 *
 * @param serie bookings a series delete would remove (same group and customer), 1 without a group
 * @param cliente every booking of the same customer, which a repricing to all would change
 */
public record AgendamentoContagens(long serie, long cliente) {
}
