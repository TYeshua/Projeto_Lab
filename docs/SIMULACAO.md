# Simulação com robôs: dois laboratórios vivos na homologação

Dezesseis robôs usam o lab-manager de verdade, pela tela e com dados reais no banco, sem mock. São dois laboratórios, cada um com uma coordenação e sete bolsistas. Os robôs se cadastram, entram, escrevem, revisam e erram como gente.

Código: `frontend/tests/simulacao` e `frontend/scripts/robos`. Workflow: `.github/workflows/simulacao.yml`.

## O elenco

| Laboratório | Coordenação | Bolsistas |
|---|---|---|
| Laboratório Robô Alfa (Perfuração), projeto ALFA-01 | Helena Prado (robô) | Ana, Bruno, Carla, Diego, Eduarda, Fábio, Gabriela |
| Laboratório Robô Beta (Reservatórios), projeto BETA-01 | Ricardo Amaral (robô) | Heitor, Isabela, João Pedro, Karina, Lucas, Marina, Nicolas |

Todos os nomes levam "(robô)". Cada bolsista tem um tema de plano e um **jeito** de trabalhar:

| Jeito | Como se comporta |
|---|---|
| pontual | Entrega no prazo. |
| caprichoso | Escreve mais, anexa foto, organiza as tarefas. |
| sucinto | Escreve uma linha. |
| atrasado | Aparece em metade dos dias e se desculpa. |
| sumido | Quase não aparece. |

Alguns bolsistas usam o celular (tela estreita, toque). Os robôs:
- digitam com ritmo e corrigem um erro de digitação de vez em quando;
- leem antes de clicar e rolam a página aos poucos.

## Montagem (uma vez)

Os robôs fazem a montagem pelo app, nesta ordem:
1. As duas coordenações se cadastram, ativam o autenticador lendo a chave na tela, criam o laboratório e o projeto e geram o link de convite.
2. Os 14 bolsistas abrem o convite e se cadastram por ele.
3. A coordenação aprova cada pedido de entrada.
4. Cada bolsista cria o plano, preenche as seis partes (com cronograma) e envia.
5. A coordenação revisa:
   - pede ajustes aos desleixados;
   - homologa os outros como "plano já em andamento", acompanhado a partir de hoje.
6. Os desleixados ajustam e reenviam, e a coordenação homologa.

Para rodar a montagem, **na sua máquina**:

```sh
cd frontend
npm run robos:montar
```

- Na primeira vez, o comando pergunta o seu e-mail. Os robôs usam apelidos dele (`voce+robo-alfa-ana@gmail.com`), então, se a homologação pedir confirmação, os e-mails chegam na sua caixa.
- **Os navegadores abrem e você assiste**, um robô por vez, em velocidade de gente.
- A montagem leva uma a duas horas.
- Pode parar e rodar de novo: o que já foi feito é pulado.
- No fim, o comando pergunta se pode guardar o cofre como o segredo `ROBOS_COFRE` do GitHub. Responda `s` para a rotina rodar sozinha.

### Antes da montagem: confirmação de e-mail

No Supabase da homologação, abra **Authentication → Sign In / Providers → Email** e veja **Confirm email**.

- **Desligada:** os robôs entram direto. É o recomendado para a homologação.
- **Ligada:** cada robô espera você clicar no link que chega na sua caixa, com até 30 minutos por robô.
  - O envio padrão do Supabase manda poucos e-mails por hora, então 16 cadastros podem levar horas.
  - Para a montagem, vale desligar e religar depois.

## Rotina (todo dia)

**Toda manhã às 09:17 de Belém**, no GitHub Actions, cada robô vive um dia:
- **Bolsistas:**
  - aparecem ou não, conforme o jeito; no fim de semana, quase ninguém aparece;
  - quem aparece escreve o relatório da vez (ou corrige o que voltou), mexe no quadro de tarefas e lê as notificações.
- **Coordenação, no fim do dia:**
  - passa pela fila de revisão, validando a maioria e devolvendo alguns para ajuste;
  - homologa os planos que voltaram;
  - às segundas publica um aviso, às quartas marca a reunião do grupo e às vezes cria uma demanda.

Para rodar um dia agora, na sua máquina, assistindo:

```sh
npm run robos:rotina
```

Também dá para disparar no GitHub: *Actions → simulacao → Run workflow → rotina*.

## Como acompanhar

- **Ao vivo:** `npm run robos:montar` e `npm run robos:rotina` abrem os navegadores. Com `-- --sem-ver`, rodam escondidos.
- **Diário dos robôs:** `npm run robos:diario` abre `frontend/.robos/diario.html`, a linha do tempo com filtro por laboratório, por robô e só os tropeços.
  - Com `npm run robos:diario -- --baixar`, junta também os dias que rodaram no GitHub.
  - Cada rodada no GitHub também mostra o diário na aba *Summary*.
- **Vídeos:** cada sessão da sua máquina fica gravada em `frontend/.robos/videos/<data>/<robô>/`. As capturas dos tropeços ficam em `frontend/.robos/falhas/`.
- **No app:** os dados estão na homologação. Você pode entrar como uma das coordenações robô com o e-mail e a senha do cofre (`frontend/.robos/cofre.json`). A chave do autenticador está no mesmo arquivo; cadastre-a no seu aplicativo.

## Segurança

O repositório é público, e os logs e artefatos do GitHub também são.

- **Fora do Git:** o cofre (e-mails, senhas sorteadas e chaves dos robôs), as sessões e os vídeos ficam em `frontend/.robos/`, que está no `.gitignore`.
- **No GitHub:** o cofre vai para um segredo. A rotina de lá não grava vídeo, trace nem captura, e o diário publicado só tem o nome do robô e o que ele fez.
- **Isolamento:** os laboratórios dos robôs ficam isolados. Ninguém real entra neles, e os robôs não veem nada de fora (isso é o próprio RLS do app).
- **Ensaio:** a cada PR que mexe nos robôs, o workflow roda a montagem e um dia de rotina no Supabase local do CI, que é descartável. Assim, uma mudança de tela que quebre um roteiro aparece antes de chegar à homologação.

Para **desligar a simulação**, apague o segredo `ROBOS_COFRE`. A rotina passa a só avisar no resumo.
