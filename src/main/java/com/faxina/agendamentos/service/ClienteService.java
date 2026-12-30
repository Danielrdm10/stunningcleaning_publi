package com.faxina.agendamentos.service;

import com.faxina.agendamentos.domain.Cliente;
import com.faxina.agendamentos.dto.CadastroClienteRequest;
import com.faxina.agendamentos.exception.BusinessException;
import com.faxina.agendamentos.exception.ResourceNotFoundException;
import com.faxina.agendamentos.repository.AgendamentoRepository;
import com.faxina.agendamentos.repository.ClienteRepository;
import com.faxina.agendamentos.repository.UsuarioRepository;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ClienteService {
    private final ClienteRepository clienteRepository;
    private final UsuarioRepository usuarioRepository;
    private final AgendamentoRepository agendamentoRepository;
    private final PasswordEncoder passwordEncoder;
    private final String senhaPadraoCliente;
    private final MapperService mapperService;
    private final TelefoneService telefoneService;

    public ClienteService(
            @Value("${app.customer.default-password}") String senhaPadraoCliente,
            ClienteRepository clienteRepository,
            UsuarioRepository usuarioRepository,
            AgendamentoRepository agendamentoRepository,
            PasswordEncoder passwordEncoder,
            MapperService mapperService,
            TelefoneService telefoneService
    ) {
        this.clienteRepository = clienteRepository;
        this.usuarioRepository = usuarioRepository;
        this.agendamentoRepository = agendamentoRepository;
        this.passwordEncoder = passwordEncoder;
        this.senhaPadraoCliente = senhaPadraoCliente;
        this.mapperService = mapperService;
        this.telefoneService = telefoneService;
    }

    public List<Cliente> listar() {
        return clienteRepository.findAll();
    }

    public Cliente buscar(Long id) {
        return clienteRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente nao encontrado"));
    }

    public Cliente buscarPorEmail(String email) {
        return clienteRepository.findByUsuarioEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente nao encontrado"));
    }

    @Transactional
    public Cliente criar(CadastroClienteRequest request) {
        String email = emailOuGerado(request.email(), "customer");
        if (usuarioRepository.existsByEmail(email)) {
            throw new BusinessException("Email ja cadastrado");
        }
        Cliente cliente = new Cliente();
        cliente.setUsuario(new com.faxina.agendamentos.domain.Usuario());
        cliente.getUsuario().setNome(request.nome());
        cliente.getUsuario().setEmail(email);
        cliente.getUsuario().setSenha(passwordEncoder.encode(senhaOuPadrao(request.senha())));
        cliente.getUsuario().setPerfil(com.faxina.agendamentos.domain.Perfil.CLIENTE);
        cliente.setTelefone(telefoneService.normalizarObrigatorio(request.telefone()));
        cliente.setEndereco(mapperService.toEndereco(request.endereco()));
        cliente.setObservacoes(observacoes(request.observacoes()));
        return clienteRepository.save(cliente);
    }

    @Transactional
    public Cliente atualizar(Long id, CadastroClienteRequest request) {
        Cliente cliente = buscar(id);
        String email = emailOuAtual(request.email(), cliente.getUsuario().getEmail());
        if (!cliente.getUsuario().getEmail().equals(email) && usuarioRepository.existsByEmail(email)) {
            throw new BusinessException("Email ja cadastrado");
        }
        cliente.getUsuario().setNome(request.nome());
        cliente.getUsuario().setEmail(email);
        if (request.senha() != null && !request.senha().isBlank()) {
            cliente.getUsuario().setSenha(passwordEncoder.encode(request.senha()));
        }
        cliente.setTelefone(telefoneService.normalizarObrigatorio(request.telefone()));
        mapperService.updateEndereco(cliente.getEndereco(), request.endereco());
        cliente.setObservacoes(observacoes(request.observacoes()));
        return cliente;
    }

    private String observacoes(String valor) {
        return valor == null || valor.isBlank() ? null : valor.trim();
    }

    private String senhaOuPadrao(String senha) {
        return senha == null || senha.isBlank() ? senhaPadraoCliente : senha;
    }

    private String emailOuAtual(String email, String atual) {
        return email == null || email.isBlank() ? atual : email;
    }

    private String emailOuGerado(String email, String prefixo) {
        return email == null || email.isBlank()
                ? prefixo + "-" + System.currentTimeMillis() + "@internal.local"
                : email;
    }

    @Transactional
    public void remover(Long id) {
        Cliente cliente = buscar(id);
        if (agendamentoRepository.countByClienteId(id) > 0) {
            throw new BusinessException("This customer has bookings and cannot be deleted. Remove the bookings first.");
        }
        clienteRepository.delete(cliente);
    }
}
