package com.faxina.agendamentos.domain;

/** How often a booking series repeats. Every occurrence of a series is stored as its own booking. */
public enum Recorrencia {
    UNICO,
    SEMANAL,
    A_CADA_10_DIAS,
    QUINZENAL,
    A_CADA_3_SEMANAS,
    A_CADA_4_SEMANAS,
    MENSAL_DIA;

    public boolean recorrente() {
        return this != UNICO;
    }
}
