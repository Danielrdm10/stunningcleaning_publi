package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Endereco;
import com.faxina.agendamentos.dto.EnderecoOpcionalRequest;
import com.faxina.agendamentos.dto.EnderecoRequest;
import org.springframework.stereotype.Component;

@Component
public class MapperService {

    private static final String PAIS_PADRAO = "USA";

    public Endereco toEndereco(EnderecoRequest request) {
        Endereco endereco = new Endereco();
        updateEndereco(endereco, request);
        return endereco;
    }

    public void updateEndereco(Endereco endereco, EnderecoRequest request) {
        endereco.setStreet1(texto(request.street1()));
        endereco.setStreet2(texto(request.street2()));
        endereco.setCity(texto(request.city()));
        endereco.setState(estado(request.state()));
        endereco.setZipCode(texto(request.zipCode()));
        endereco.setCountry(texto(request.country()) == null ? PAIS_PADRAO : texto(request.country()));
    }

    /** Returns {@code null} when nothing was filled in, so the owner simply has no address on file. */
    public Endereco toEnderecoOpcional(EnderecoOpcionalRequest request) {
        if (request == null || request.vazio()) {
            return null;
        }
        Endereco endereco = new Endereco();
        updateEnderecoOpcional(endereco, request);
        return endereco;
    }

    public void updateEnderecoOpcional(Endereco endereco, EnderecoOpcionalRequest request) {
        endereco.setStreet1(texto(request.street1()));
        endereco.setStreet2(texto(request.street2()));
        endereco.setCity(texto(request.city()));
        endereco.setState(estado(request.state()));
        endereco.setZipCode(texto(request.zipCode()));
        endereco.setCountry(texto(request.country()));
    }

    private String estado(String valor) {
        String estado = texto(valor);
        return estado == null ? null : estado.toUpperCase();
    }

    private String texto(String valor) {
        return valor == null || valor.isBlank() ? null : valor.trim();
    }
}
