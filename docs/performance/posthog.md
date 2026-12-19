# PostHog no app

Configure `POSTHOG_PROJECT_TOKEN` (token de projeto iniciado por `phc_`) e
`POSTHOG_REGION` (`us` ou `eu`) no servidor do app. Use projetos separados
para homologação e produção. Na Vercel, selecione Preview e a branch
`develop` para homologação. Faça novo deploy após alterar as variáveis.
Para desativar, remova o token e publique novamente.

## Validação

1. Abra a Agenda com uma conta autorizada e recarregue a página.
2. Em Activity no PostHog, filtre por `module_load`, `module = calendar`
   e `environment = preview`. Confira a versão do app.
3. Com DNT ou GPC ativo, o mesmo carregamento deve ficar fora da coleta.
4. Acompanhe falhas de entrega nos logs do servidor pelo prefixo `[PostHog]`.

## Interpretação

- Conte eventos por módulo e versão. Cada evento usa um identificador aleatório
  descartável. Pessoas únicas, sessões, retenção e funis por pessoa não são
  métricas válidas nessa configuração.
- `module_load` registra uma solicitação autorizada de renderização no servidor
  de Home, Agenda, Escalas, Repertório ou Eventos. Pode incluir atualizações
  da página e falhas posteriores. Não mede conclusão da renderização nem
  interações atendidas apenas pelo cache do navegador.
- `$exception` registra erros recebidos por `onRequestError` do Next.js,
  inclusive em outras rotas, classificadas como `other`. O agrupamento usa
  módulo e classe genérica. Consulte os logs internos para investigar.
- O servidor envia somente propriedades predefinidas. Não há SDK no navegador,
  cookies de analytics, gravação de sessão, URLs, mensagens ou pilhas de erro
  no envio. O transporte tem limite de 1,2 segundo e não repete tentativas.
