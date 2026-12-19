import { CURRENT_APP_VERSION } from "@/config/release-notes-version";

export { CURRENT_APP_VERSION } from "@/config/release-notes-version";

export interface ReleaseFeature {
  title: string;
  description: string;
  iconName:
    | "CheckSquare2Icon"
    | "LayoutDashboardIcon"
    | "KanbanIcon"
    | "SmartphoneIcon"
    | "BellIcon"
    | "SparklesIcon"
    | "MusicIcon"
    | "CalendarDaysIcon"
    | "UsersIcon"
    | "ShieldCheckIcon"
    | "HeartHandshakeIcon";
  badge?: string;
}

export interface ReleaseModuleGroup {
  moduleName: string;
  badge?: string;
  features: ReleaseFeature[];
}

export interface ReleaseNote {
  version: string;
  title: string;
  subtitle: string;
  releaseDate: string;
  isLatest?: boolean;
  moduleGroups: ReleaseModuleGroup[];
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: CURRENT_APP_VERSION,
    title: "Cronograma e escalas mais simples de acompanhar",
    subtitle:
      "Atualize o repertório com menos etapas e acompanhe os avisos de escala enviados pelo WhatsApp.",
    releaseDate: "19 de dezembro de 2026",
    isLatest: true,
    moduleGroups: [
      {
        moduleName: "Cronograma",
        features: [
          {
            title: "Repertório atualizado com mais facilidade",
            description:
              "Cada novo item começa sem a música anterior selecionada. O repertório se atualiza sem recarregar a página e os itens aparecem mais rápido ao salvar.",
            iconName: "MusicIcon",
          },
        ],
      },
      {
        moduleName: "Escalas e WhatsApp",
        features: [
          {
            title: "Avisos automáticos com histórico de envio",
            description:
              "As notificações de escala são enviadas automaticamente pelo WhatsApp, e o histórico ajuda a acompanhar cada envio.",
            iconName: "BellIcon",
          },
          {
            title: "Reenvie avisos pendentes",
            description:
              "Em Equipes, toque em Reenviar para tentar de novo quando o envio falhar. Marque Incluir quem já recebeu para repetir o aviso. Mensagens na fila ou em envio ficam de fora.",
            iconName: "SmartphoneIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.19.1",
    title: "Mais informações para identificar falhas",
    subtitle:
      "Agora a equipe consegue identificar em quais áreas do aplicativo os erros acontecem com mais frequência.",
    releaseDate: "19 de dezembro de 2026",
    isLatest: false,
    moduleGroups: [
      {
        moduleName: "Estabilidade e privacidade",
        features: [
          {
            title: "Acompanhamento de falhas por área",
            description:
              "Contamos carregamentos e registramos tipos de erro para priorizar correções. Esses registros não incluem nomes, mensagens ou o conteúdo da sua igreja.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.19.0",
    title: "Navegação muito mais rápida em todo o app",
    subtitle:
      "Eliminamos os principais engasgos ao abrir a tela inicial, navegar pela Agenda, filtrar Escalas e alternar entre o Cronograma e as Equipes dos cultos.",
    releaseDate: "19 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Início e Eventos",
        badge: "Desempenho",
        features: [
          {
            title: "Painel inicial até 3× mais rápido",
            description:
              "A abertura da tela inicial foi otimizada para mostrar o próximo culto, suas escalas, tarefas e cobertura de liderança em cerca de um segundo.",
            iconName: "LayoutDashboardIcon",
            badge: "Agilidade",
          },
          {
            title: "Troca instantânea para a aba de Equipes",
            description:
              "Ao abrir um culto ou ensaio, o cronograma aparece primeiro e os dados das equipes ficam prontos em segundo plano, evitando travamentos ao trocar de aba.",
            iconName: "UsersIcon",
            badge: "Fluidez",
          },
        ],
      },
      {
        moduleName: "Agenda e Escalas",
        badge: "Desempenho",
        features: [
          {
            title: "Mudança de mês sem espera na Agenda",
            description:
              "Ao apontar ou focar nos botões de avançar e voltar período na Agenda, o próximo período já começa a ser preparado — respeitando conexões lentas e economia de dados.",
            iconName: "CalendarDaysIcon",
            badge: "Agenda",
          },
          {
            title: "Filtros instantâneos em Escalas",
            description:
              "Alternar entre escalas pendentes, completas, departamentos ou busca responde na hora, mantendo o endereço da página atualizado e o botão Voltar do navegador funcionando normalmente.",
            iconName: "CheckSquare2Icon",
            badge: "Escalas",
          },
        ],
      },
      {
        moduleName: "Repertório e Modo Offline",
        badge: "Leveza e Privacidade",
        features: [
          {
            title: "Listagem de músicas mais leve",
            description:
              "A página de Repertório carrega apenas as informações essenciais de cada música e busca a cifra e a letra completas no momento em que você abre ou edita.",
            iconName: "MusicIcon",
            badge: "Repertório",
          },
          {
            title: "Modo offline isolado por conta e departamento",
            description:
              "Os dados salvos para uso sem internet agora ficam separados por igreja e usuário, expiram automaticamente após sete dias, são limpos ao trocar de conta e respeitam as permissões de cada líder.",
            iconName: "ShieldCheckIcon",
            badge: "Privacidade",
          },
        ],
      },
    ],
  },
  {
    version: "1.18.3",
    title: "Avisos de Escala no WhatsApp",
    subtitle:
      "Quem é escalado recebe a mensagem de novo: a posse da instância deixou de ser recusada por engano, o aviso sai pela fila com intervalo e a tela mostra \"digitando\" antes de enviar.",
    releaseDate: "5 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Escalas e WhatsApp",
        badge: "Correção",
        features: [
          {
            title: "Instância da igreja volta a ser aceita",
            description:
              "A checagem de posse comparava o nome do perfil do WhatsApp com o nome da instância e derrubava o canal sozinho, mesmo conectado. Agora a posse é confirmada pela lista de instâncias da plataforma, uma falha de rede não desconecta mais e o canal desligado por engano se recupera sozinho.",
            iconName: "ShieldCheckIcon",
            badge: "Conexão",
          },
          {
            title: "Salvar escala envia os avisos",
            description:
              "Cada departamento na aba Escalas e equipes tem o botão Salvar, que coloca na fila o aviso de quem está escalado — uma mensagem por pessoa, sem repetir quem já recebeu, com intervalo entre elas para não sobrecarregar o WhatsApp.",
            iconName: "BellIcon",
            badge: "Fila",
          },
          {
            title: "Digitando antes de enviar",
            description:
              "Antes de cada mensagem o contato mostra \"digitando\", como numa conversa real. Se esse aviso falhar, a mensagem é enviada mesmo assim.",
            iconName: "SmartphoneIcon",
            badge: "Presença",
          },
        ],
      },
      {
        moduleName: "Integrações",
        badge: "Correção",
        features: [
          {
            title: "Teste do Brevo sem falso 403",
            description:
              "O teste da integração usava um endpoint que a chave de envio não pode ler e acusava 403. Agora ele valida pelo próprio envio, então o status mostra saudável quando a chave realmente pode enviar.",
            iconName: "CheckSquare2Icon",
            badge: "E-mail",
          },
        ],
      },
      {
        moduleName: "Desempenho",
        badge: "Interno",
        features: [
          {
            title: "Monitoramento só em produção",
            description:
              "O monitoramento foi desativado durante o desenvolvimento para reduzir o uso de memória e o volume de registros locais.",
            iconName: "SparklesIcon",
            badge: "Ferramentas",
          },
        ],
      },
    ],
  },
  {
    version: "1.18.2",
    title: "Escalação Atualiza na Hora",
    subtitle:
      "Adicionar ou remover alguém de uma escala agora aparece imediatamente na tela, sem esperar cache e sem o erro ao escalar de novo.",
    releaseDate: "5 de dezembro de 2026",
    isLatest: false,
    moduleGroups: [
      {
        moduleName: "Escalas",
        badge: "Correção",
        features: [
          {
            title: "Escalar mostra na hora",
            description:
              "A tela do evento deixou de ler a escalação de um cache de dois minutos: cada abertura e cada atualização mostra o estado real, inclusive em outra instância do app.",
            iconName: "UsersIcon",
            badge: "Atualização",
          },
          {
            title: "Remover some e não volta",
            description:
              "Remover passou a usar o mesmo caminho de gravar, que limpa o cache da tela e avisa a pessoa. Não há mais a pessoa \"voltando\" para a lista nem erro ao escalá-la de novo.",
            iconName: "CheckSquare2Icon",
            badge: "Consistência",
          },
        ],
      },
    ],
  },
  {
    version: "1.18.1",
    title: "Escalação de Voluntários Corrigida",
    subtitle:
      "Cultos recorrentes voltaram a aceitar escalação pela API: a escala é criada na hora e o voluntário é gravado, inclusive em substituições.",
    releaseDate: "5 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Correções",
        badge: "Escalas",
        features: [
          {
            title: "Escalar deixou de falhar em cultos recorrentes",
            description:
              "Eventos recorrentes são criados sem uma linha de escala. O endpoint v1 fazia um inner join e respondia \"Event not found in organization\" mesmo com o evento existindo. Agora a escala é criada sob demanda antes de gravar a escalação.",
            iconName: "ShieldCheckIcon",
            badge: "API v1",
          },
          {
            title: "Substituições cobertas",
            description:
              "O mesmo fluxo é usado ao aceitar uma substituição, então o voluntário substituto também é escalado sem depender de a escala já existir.",
            iconName: "CheckSquare2Icon",
            badge: "Substituições",
          },
        ],
      },
    ],
  },
  {
    version: "1.18.0",
    title: "Presença no Ensaio, Visão do Líder e Primeiros Passos",
    subtitle:
      "A liderança passou a ver a cobertura de cada culto e escalar direto da Home, o ensaio ganhou presença da banda e a igreja nova tem um guia de primeiros passos.",
    releaseDate: "4 de dezembro de 2026",
    isLatest: false,
    moduleGroups: [
      {
        moduleName: "Escalas",
        badge: "Novo",
        features: [
          {
            title: "Visão do Líder na Home",
            description:
              "Quem lidera troca entre \"Meu serviço\" e \"Liderar\": vê a cobertura de cada culto, quantas vagas faltam e abre a gaveta para escalar um voluntário já com a carga do mês e a disponibilidade.",
            iconName: "UsersIcon",
            badge: "Cobertura",
          },
        ],
      },
      {
        moduleName: "Ensaios",
        badge: "Novo",
        features: [
          {
            title: "Presença da Banda",
            description:
              "O estúdio do ensaio mostra quem já chegou, quem está a caminho e quem faltou, com o quórum no topo. A liderança toca para marcar e o estado salva na hora.",
            iconName: "MusicIcon",
            badge: "Presença",
          },
        ],
      },
      {
        moduleName: "Bíblia",
        badge: "Melhoria",
        features: [
          {
            title: "Passagem do domingo com dado real",
            description:
              "O cronograma do culto agora tem um campo de passagem. O cartão da Bíblia lê a referência direto do plano, em vez de adivinhar pelo título.",
            iconName: "SparklesIcon",
            badge: "Leitura",
          },
        ],
      },
      {
        moduleName: "Primeiros passos",
        badge: "Melhoria",
        features: [
          {
            title: "Guia para a igreja nova",
            description:
              "Um checklist de três passos acompanha a igreja até o primeiro culto, com atalhos para criar departamentos, convidar voluntários e agendar. Repertório vazio e buscas sem resultado também têm estado próprio, com ilustração.",
            iconName: "SparklesIcon",
            badge: "Onboarding",
          },
        ],
      },
    ],
  },
  {
    version: "1.17.2",
    title: "Conexão do WhatsApp Confiável",
    subtitle:
      "O QR Code voltou a aparecer de verdade e a tela só anuncia WhatsApp conectado depois que o celular conclui a vinculação.",
    releaseDate: "3 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Comunicação",
        badge: "Correção",
        features: [
          {
            title: "QR Code lido no formato do provedor",
            description:
              "A Evolution Go devolve o QR nos campos com maiúscula; a leitura agora aceita as duas grafias e nunca confunde o link do WhatsApp com a imagem, então o QR aparece em vez de um erro.",
            iconName: "SmartphoneIcon",
            badge: "WhatsApp",
          },
          {
            title: "\"Conectado\" só com o celular vinculado",
            description:
              "Durante o pareamento o provedor fica conectado por alguns segundos antes de vincular. A tela passou a esperar a confirmação real do vínculo e se corrige sozinha se o status salvo estiver desatualizado.",
            iconName: "CheckSquare2Icon",
            badge: "Status",
          },
        ],
      },
    ],
  },
  {
    version: "1.17.1",
    title: "Bíblia Editorial, Arte nos Eventos e QR do WhatsApp",
    subtitle:
      "A Bíblia ganhou folha de leitura, contexto e passagens do domingo; as telas de evento receberam a arte do Santuário; e o QR Code do WhatsApp voltou a aparecer.",
    releaseDate: "2 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Bíblia",
        badge: "Novo",
        features: [
          {
            title: "Leitura com contexto",
            description:
              "A leitura deixou de ser só o leitor embutido: agora vem em uma folha editorial, com o versículo do dia e uma coluna de contexto ao lado no desktop e abaixo no celular.",
            iconName: "SparklesIcon",
            badge: "Leitura",
          },
          {
            title: "Passagens do domingo",
            description:
              "O cartão de passagens mostra a leitura do próximo culto e a nota do cronograma. Quando não há leitura reconhecida, ele diz isso com clareza — sem inventar referência.",
            iconName: "CalendarDaysIcon",
            badge: "Culto",
          },
        ],
      },
      {
        moduleName: "Eventos",
        badge: "Melhoria",
        features: [
          {
            title: "Arte do Santuário nas telas de evento",
            description:
              "As telas de evento receberam a ilustração panorâmica no desktop e a arte clara no celular, ao lado do cabeçalho, sem cobrir o conteúdo.",
            iconName: "LayoutDashboardIcon",
            badge: "Visual",
          },
        ],
      },
      {
        moduleName: "WhatsApp",
        badge: "Correção",
        features: [
          {
            title: "QR Code volta a aparecer",
            description:
              "O cartão de conexão aceita o formato real da Evolution Go, inclusive o QR com quebra de linha e o sufixo do código de pareamento. Se a instância já estiver conectada, a tela mostra isso em vez de erro.",
            iconName: "SmartphoneIcon",
            badge: "Conexão",
          },
        ],
      },
    ],
  },
  {
    version: "1.17.0",
    title: "Bíblia na Navegação e Acesso Direto às Configurações",
    subtitle:
      "A Bíblia ganhou o lugar dela entre os domínios da igreja, e os atalhos de perfil e WhatsApp agora levam direto às Configurações, sem um passo extra.",
    releaseDate: "1 de dezembro de 2026",
    isLatest: false,
    moduleGroups: [
      {
        moduleName: "Navegação",
        badge: "Melhoria",
        features: [
          {
            title: "Bíblia como domínio próprio",
            description:
              "A Bíblia passou a ser um dos domínios da barra lateral e do menu do celular, junto de Início, Cultos & Escalas, Louvor, Pessoas e Comunicação. O trilho recolhido de 56px agora tem teste automatizado.",
            iconName: "LayoutDashboardIcon",
            badge: "Domínios",
          },
        ],
      },
      {
        moduleName: "Configurações",
        badge: "Melhoria",
        features: [
          {
            title: "Um clique até as Configurações",
            description:
              "O avatar, o menu do usuário e o atalho do app instalado levam direto às Configurações da conta; o item de WhatsApp leva à aba certa. Links antigos salvos continuam funcionando.",
            iconName: "ShieldCheckIcon",
            badge: "Atalhos",
          },
        ],
      },
    ],
  },
  {
    version: "1.16.0",
    title: "Home Completa e Modo Palco",
    subtitle:
      "A Home mostra a equipe e o repertório do próximo culto, as Configurações deixaram de depender de ações antigas e o Louvor ganhou uma tela de palco para cantar e tocar ao vivo.",
    releaseDate: "1 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Home",
        badge: "Novo",
        features: [
          {
            title: "Quem está no próximo culto",
            description:
              "O destaque do próximo culto mostra quantas funções já estão preenchidas, quantas vagas faltam (ou Equipe completa), as músicas do repertório com seus tons e há quanto tempo você serve na igreja.",
            iconName: "UsersIcon",
            badge: "Equipe",
          },
          {
            title: "Tudo em um só olhar",
            description:
              "As informações chegam junto com o próximo culto — sem esperar uma segunda consulta — e o bloco inteiro desaparece quando não há culto futuro.",
            iconName: "LayoutDashboardIcon",
            badge: "Dados",
          },
        ],
      },
      {
        moduleName: "Configurações",
        badge: "Melhoria",
        features: [
          {
            title: "Link de calendário com filtros",
            description:
              "Ao criar ou editar a assinatura do calendário, escolha se entram cultos, ensaios, eventos de departamento e suas escalas. Tudo salvo pela API, com o mesmo link renovável.",
            iconName: "CalendarDaysIcon",
            badge: "Calendário",
          },
        ],
      },
      {
        moduleName: "Louvor",
        badge: "Novo",
        features: [
          {
            title: "Modo Palco",
            description:
              "Uma tela cheia e escura para tocar ao vivo: cifra com transposição em semitons, rolagem automática em quatro velocidades e troca de música pelo repertório.",
            iconName: "MusicIcon",
            badge: "Palco",
          },
          {
            title: "Sem inventar seção",
            description:
              "Os títulos de Verso e Refrão aparecem apenas quando a cifra já traz essa marcação; caso contrário, a tela mostra o texto como está.",
            iconName: "SparklesIcon",
            badge: "Fidelidade",
          },
        ],
      },
    ],
  },
  {
    version: "1.15.0",
    title: "Dados da Home e Filtros de Calendário pela API",
    subtitle:
      "A API passou a entregar a equipe e o repertório do próximo culto junto com o tempo de casa, e o link de calendário aceita escolher o que entra na assinatura.",
    releaseDate: "1 de dezembro de 2026",
    moduleGroups: [
      {
        moduleName: "Home",
        badge: "Melhoria",
        features: [
          {
            title: "Equipe e repertório do próximo culto em uma chamada",
            description:
              "A Home passa a receber quem está escalado, as músicas com seus tons e há quanto tempo você está na igreja, sem precisar de várias requisições.",
            iconName: "UsersIcon",
            badge: "Dados",
          },
        ],
      },
      {
        moduleName: "Calendário",
        badge: "Melhoria",
        features: [
          {
            title: "Assinatura do calendário do seu jeito",
            description:
              "Ao criar ou editar o link de calendário, dá para escolher se entram cultos, ensaios, eventos de departamento e suas escalas.",
            iconName: "CalendarDaysIcon",
            badge: "Feed",
          },
        ],
      },
    ],
  },
  {
    version: "1.14.0",
    title: "Louvor no Santuário Editorial",
    subtitle:
      "O catálogo de músicas ganhou o visual do Santuário, com tom em destaque e o repertório do próximo culto ao lado das cifras.",
    releaseDate: "30 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Músicas & Repertório",
        badge: "Novo",
        features: [
          {
            title: "Catálogo com a cara do Santuário",
            description:
              "O cabeçalho mostra quantas canções estão catalogadas e uma ilustração do ministério de louvor; cada música traz o tom como selo, mais fácil de ler à distância.",
            iconName: "MusicIcon",
            badge: "Catálogo",
          },
          {
            title: "Repertório do próximo culto ao lado",
            description:
              "Um painel lateral lista as músicas do próximo culto com numeração, tom e tempo, e leva direto para a cifra ao vivo. O painel aparece quando existe um culto futuro com repertório definido.",
            iconName: "CalendarDaysIcon",
            badge: "Repertório",
          },
        ],
      },
    ],
  },
  {
    version: "1.13.1",
    title: "Home Legível no Tema Escuro e com Ilustrações",
    subtitle:
      "O destaque do próximo culto agora fica legível no modo escuro e a Home ganhou as ilustrações do Santuário, com a arte do encontro e o card de primeiros passos.",
    releaseDate: "30 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Home",
        badge: "Correção",
        features: [
          {
            title: "Destaque do culto legível no escuro",
            description:
              "O bloco verde do próximo culto passa a usar cores próprias, iguais nos dois temas: título, horário e os botões Ver detalhes e Abrir agenda ficam com contraste correto também no modo escuro.",
            iconName: "LayoutDashboardIcon",
            badge: "Tema escuro",
          },
          {
            title: "Ilustrações do Santuário na Home",
            description:
              "A arte do sol, arcos e onda aparece no destaque do culto no computador, e o card de primeiros passos ganha a ilustração de portas abertas, nos dois tamanhos de tela.",
            iconName: "SparklesIcon",
            badge: "Ilustração",
          },
        ],
      },
    ],
  },
  {
    version: "1.13.0",
    title: "Telas do Santuário Editorial",
    subtitle:
      "A Home, a Agenda, as Escalas e as Configurações ganharam o novo visual do Santuário Editorial, com a mesma navegação por domínios e dados vindos da API v1 — mais rápido e consistente no computador e no celular.",
    releaseDate: "30 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Home",
        badge: "Novo",
        features: [
          {
            title: "Início com a cara do Santuário",
            description:
              "Saudação editorial, o próximo culto em destaque, pendências da semana, versículo, tarefas e aniversariantes em um panorama único. No celular, o resumo da semana e os avisos da liderança ficam à mão.",
            iconName: "LayoutDashboardIcon",
            badge: "Redesenho",
          },
          {
            title: "Cores e tipografia do Santuário",
            description:
              "Pergaminho, alabastro e ouro sagrado chegam aos tokens do sistema, com Fraunces nos títulos e Inter no texto — sem mudar o contraste das telas que já existiam.",
            iconName: "SparklesIcon",
            badge: "Identidade",
          },
        ],
      },
      {
        moduleName: "Agenda & Escalas",
        badge: "Melhoria",
        features: [
          {
            title: "Agenda completa em uma leitura",
            description:
              "Cultos, escalas, indisponibilidades e aniversários aparecem juntos na agenda, com filtros por período e o mesmo desenho no computador e no celular.",
            iconName: "CalendarDaysIcon",
            badge: "Agenda",
          },
          {
            title: "Detalhe do evento com cobertura da equipe",
            description:
              "Ao abrir um culto você vê quantas funções já estão preenchidas e quantas vagas faltam, além do cronograma e de quem está escalado.",
            iconName: "UsersIcon",
            badge: "Eventos",
          },
          {
            title: "Escalas com um toque",
            description:
              "A grade por função mostra quem serve em cada encontro e as vagas abertas; o membro confirma, recusa ou pede substituto sem sair da tela.",
            iconName: "CheckSquare2Icon",
            badge: "Escalas",
          },
          {
            title: "Disponibilidade respeitando o período",
            description:
              "A indisponibilidade agora distingue dia inteiro de um período específico, então quem só pode à noite não é marcado como ausente no culto da manhã.",
            iconName: "HeartHandshakeIcon",
            badge: "Cuidado",
          },
        ],
      },
      {
        moduleName: "Configurações",
        badge: "Melhoria",
        features: [
          {
            title: "Tudo salvo pela API v1",
            description:
              "Perfil, preferências do calendário, links de assinatura, sessões, chaves de acesso, WhatsApp e permissões passam a ler e gravar pela mesma API, com validação e isolamento por igreja.",
            iconName: "ShieldCheckIcon",
            badge: "Consistência",
          },
          {
            title: "Link de calendário renovável",
            description:
              "Ao rotacionar o link, o novo endereço aparece uma única vez — o anterior deixa de funcionar, mantendo a agenda protegida.",
            iconName: "CalendarDaysIcon",
            badge: "Segurança",
          },
        ],
      },
    ],
  },
  {
    version: "1.12.0",
    title: "Navegação Renovada do Santuário Editorial",
    subtitle:
      "A navegação do app foi reorganizada em 6 domínios, com barra lateral mais ampla no computador, trilho recolhido, sub-abas contextuais e um menu mobile enxuto — mais rápido de achar o que importa no dia a dia da igreja.",
    releaseDate: "30 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Navegação",
        badge: "Novo",
        features: [
          {
            title: "Seis domínios no lugar de sete grupos",
            description:
              "Início, Cultos & Escalas, Louvor, Pessoas, Comunicação e Bíblia, seguidos de Minhas tarefas e Operações. A barra lateral do computador ficou mais larga e legível, com o trilho recolhido de 56px quando você precisa de mais espaço.",
            iconName: "LayoutDashboardIcon",
            badge: "Computador",
          },
          {
            title: "Sub-abas que acompanham onde você está",
            description:
              "Dentro de Cultos & Escalas aparecem Agenda, Cultos e eventos, Escalas e Disponibilidade; em Pessoas, Pessoas, Departamentos e Aniversariantes. O link direto mantém a sub-aba certa ao abrir.",
            iconName: "CalendarDaysIcon",
            badge: "Contexto",
          },
          {
            title: "Menu mobile espelhado e mais confortável",
            description:
              "O menu do celular agora mostra os mesmos 6 domínios, com o tema e o sair apenas no seu perfil — sem duplicar opções. Botões com área de toque de 44px e texto a partir de 11px.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
        ],
      },
      {
        moduleName: "Ajustes de Experiência",
        badge: "Correção",
        features: [
          {
            title: "Menu indica a tela ativa",
            description:
              "O botão Explorar passa a indicar quando você está em uma área aberta por ele, e o peso do texto não muda mais ao selecionar um item — o destaque fica só na pílula.",
            iconName: "SparklesIcon",
            badge: "Detalhe",
          },
          {
            title: "Cabeçalho visível no menu",
            description:
              "O menu mobile abre com título e o nome da igreja, em vez de uma tela sem referência.",
            iconName: "SmartphoneIcon",
            badge: "Clareza",
          },
        ],
      },
    ],
  },
  {
    version: "1.11.3",
    title: "WhatsApp Seguro e API v1 Consolidada",
    subtitle:
      "O WhatsApp da igreja voltou a parear com QR Code e passkey, ganhou proteção contra tomada de instância entre igrejas e a API v1 passou a autenticar por token com os escopos do seu papel.",
    releaseDate: "30 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "WhatsApp da Igreja",
        badge: "Correção",
        features: [
          {
            title: "QR Code aparecendo de novo",
            description:
              "A conexão agora lê o QR Code do campo correto da Evolution e mostra a imagem para escanear. Quando o WhatsApp exige passkey, aparece o botão Abrir WhatsApp Web em vez de um erro.",
            iconName: "SmartphoneIcon",
            badge: "Conexão",
          },
          {
            title: "Sua instância pertence só à sua igreja",
            description:
              "A conexão só adota a instância pelo nome exato já gravado no canal, valida o token antes de usar e confere a posse também no envio e na desconexão. Se a instância não for da igreja, nada é enviado e a tela pede um novo pareamento.",
            iconName: "ShieldCheckIcon",
            badge: "Segurança",
          },
          {
            title: "Eventos e logout corretos",
            description:
              "A instância assina os eventos no formato do Evolution Go, então as mensagens recebidas voltam a chegar, e a desconexão usa o método correto do provedor.",
            iconName: "BellIcon",
            badge: "Estabilidade",
          },
        ],
      },
      {
        moduleName: "API v1",
        badge: "Novo",
        features: [
          {
            title: "Uma API para todas as áreas",
            description:
              "Pessoas, departamentos, eventos, escalas, músicas, ensaios, tarefas, comunicação, Bíblia e arquivos passaram a viver em /api/v1, com documentação interativa em /api/docs.",
            iconName: "LayoutDashboardIcon",
            badge: "Consolidação",
          },
          {
            title: "Token com as permissões do seu papel",
            description:
              "O token de acesso agora carrega a chave correta e os escopos do seu papel na igreja, sem herdar permissões de plataforma. O mesmo token autoriza as chamadas de API com segurança.",
            iconName: "ShieldCheckIcon",
            badge: "Autenticação",
          },
        ],
      },
      {
        moduleName: "Novo Front",
        badge: "Melhoria",
        features: [
          {
            title: "Caixa de entrada, tarefas, rotinas e Bíblia integradas",
            description:
              "As telas de inbox, tarefas, rotinas em segundo plano e Bíblia agora leem e gravam pela API v1, com estados de carregamento e erro consistentes.",
            iconName: "CheckSquare2Icon",
            badge: "Integração",
          },
        ],
      },
    ],
  },
  {
    version: "1.11.2",
    title: "Cabeçalho Inteligente no Celular e no Computador",
    subtitle:
      "O topo das telas agora se adapta ao contexto de onde você está: mais foco nas páginas internas no celular e navegação clara no computador.",
    releaseDate: "27 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Navegação & Experiência",
        badge: "Melhoria",
        features: [
          {
            title: "Topo adaptado por nível da tela",
            description:
              "Nas abas principais do celular o título e o nome da igreja ficam em destaque; nas áreas abertas pelo Explorar aparece o botão de voltar; e nas páginas internas o topo fica livre só para o retorno e as ações da página.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
          {
            title: "Mais clareza ao navegar no Repertório",
            description:
              "A página de Repertório já usa o novo padrão de cabeçalho unificado, deixando títulos, ações e retorno mais consistentes entre o celular e o computador.",
            iconName: "LayoutDashboardIcon",
            badge: "Padronização",
          },
        ],
      },
    ],
  },
  {
    version: "1.11.1",
    title: "Repertório Mais Limpo e Prático no Celular",
    subtitle:
      "A busca e os filtros das músicas agora ficam juntos, o menu de filtros abre de forma mais confortável no celular e o topo da página não atrapalha a leitura ao rolar.",
    releaseDate: "27 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Músicas & Repertório",
        badge: "Melhoria",
        features: [
          {
            title: "Busca e filtros no mesmo lugar",
            description:
              "O campo de pesquisa e o botão de filtros agora formam uma única barra. No celular, os filtros abrem em uma gaveta na parte de baixo da tela, mais fácil de alcançar com uma mão.",
            iconName: "MusicIcon",
            badge: "Visual unificado",
          },
          {
            title: "Topo mais limpo no celular",
            description:
              "O cabeçalho de Repertório agora segue o padrão da Agenda, com acesso rápido para adicionar música e sem sobrepor os ícones do topo ao rolar a lista.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
        ],
      },
      {
        moduleName: "Navegação",
        badge: "Atalho",
        features: [
          {
            title: "Ensaios no menu Explorar",
            description:
              "Os ensaios ganharam um acesso rápido no menu Explorar do celular, enquanto a tela de músicas ficou mais enxuta sem abas extras.",
            iconName: "LayoutDashboardIcon",
            badge: "Acesso rápido",
          },
        ],
      },
    ],
  },
  {
    version: "1.11.0",
    title: "OpenMinistry Mais Rápido e Organizado",
    subtitle:
      "As telas abrem mais depressa, os avisos e arquivos pesados continuam sendo preparados em segundo plano e a navegação ficou mais simples.",
    releaseDate: "27 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Agenda & Escalas",
        badge: "Mais ágil",
        features: [
          {
            title: "Detalhes do evento sem espera",
            description:
              "Ao passar o mouse ou focar em um compromisso da Agenda, os detalhes já começam a ser preparados. Ao clicar, eles aparecem na hora — inclusive em cliques seguidos.",
            iconName: "CalendarDaysIcon",
            badge: "Prévia rápida",
          },
          {
            title: "Progresso que se atualiza sozinho",
            description:
              "Na tela de tarefas em andamento, o andamento da escala e dos envios atualiza automaticamente e para quando tudo termina.",
            iconName: "CheckSquare2Icon",
            badge: "Atualização automática",
          },
        ],
      },
      {
        moduleName: "Músicas & Repertório",
        badge: "Melhoria",
        features: [
          {
            title: "Cifra e letra prontas para o palco",
            description:
              "A lista e os detalhes das músicas mantêm o conteúdo anterior visível enquanto carregam, e mostram uma prévia de tela enquanto a próxima página chega.",
            iconName: "MusicIcon",
            badge: "Leitura contínua",
          },
          {
            title: "Novo repertório em duas colunas",
            description:
              "No computador, a cifra ganhou mais espaço e as referências e notas da banda ficam ao lado. No celular, a música aparece primeiro e os detalhes ficam a um toque.",
            iconName: "SmartphoneIcon",
            badge: "Tela de leitura",
          },
        ],
      },
      {
        moduleName: "Comunicação",
        badge: "Novidade",
        features: [
          {
            title: "Avisos enviados em segundo plano",
            description:
              "Depois de publicar um aviso, você recebe a confirmação na hora. O envio de WhatsApp, e-mail e notificações continua em segundo plano, sem prender a tela.",
            iconName: "BellIcon",
            badge: "Envio em background",
          },
        ],
      },
      {
        moduleName: "Configurações & Igreja",
        badge: "Organização",
        features: [
          {
            title: "Endereços mais simples",
            description:
              "As páginas da igreja agora usam endereços diretos, como /songs e /calendar. Links antigos continuam funcionando e levam automaticamente ao endereço novo.",
            iconName: "LayoutDashboardIcon",
            badge: "Navegação",
          },
          {
            title: "Área de administração da plataforma",
            description:
              "Quem administra a plataforma agora tem um espaço próprio para cuidar das igrejas, dos planos e das integrações, com senhas sempre protegidas.",
            iconName: "ShieldCheckIcon",
            badge: "Somente administradores",
          },
        ],
      },
      {
        moduleName: "Desempenho",
        badge: "Melhoria",
        features: [
          {
            title: "Carregamento mais leve",
            description:
              "O aplicativo agora fica mais perto do banco de dados, guarda a sessão no navegador por alguns minutos e faz várias consultas ao mesmo tempo. A primeira abertura e a navegação ficam mais fluidas.",
            iconName: "SparklesIcon",
            badge: "Menos espera",
          },
        ],
      },
    ],
  },
  {
    version: "1.10.1",
    title: "Equipe dos Eventos Mais Organizada",
    subtitle:
      "A equipe escalada dos eventos agora é organizada por departamento, e ficou mais fácil de ler no celular e no computador.",
    releaseDate: "24 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Eventos & Escalas",
        badge: "Melhoria",
        features: [
          {
            title: "Departamentos que abrem e fecham",
            description:
              "Ao ver os detalhes de um evento, cada departamento da equipe escalada pode ser aberto ou recolhido. Com vários departamentos, eles começam fechados para deixar a tela mais enxuta.",
            iconName: "UsersIcon",
            badge: "Equipe escalada",
          },
          {
            title: "Ajuste visual no computador",
            description:
              "Corrigimos a seta que aparecia duplicada e alinhámos o nome do departamento, a cobertura da escala e a seta no mesmo lugar no desktop.",
            iconName: "CheckSquare2Icon",
            badge: "Alinhamento",
          },
        ],
      },
    ],
  },
  {
    version: "1.10.0",
    title: "Nova Home e Agenda no Celular",
    subtitle:
      "A Home ganhou uma versão feita para o celular e outra para o desktop, e a Agenda do celular agora tem quatro visões bem organizadas.",
    releaseDate: "24 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Home",
        badge: "Novidade",
        features: [
          {
            title: "Uma Home para cada tela",
            description:
              "No celular e no tablet, uma tela enxuta com sua próxima escala e atalhos. No computador, um caderno pastoral com a semana à esquerda e versículo, tarefas e avisos à direita.",
            iconName: "LayoutDashboardIcon",
            badge: "Mobile & Desktop",
          },
          {
            title: "Versículo do Dia",
            description:
              "Abra o versículo com um toque, leia com calma no celular ou no computador e copie o texto quando quiser.",
            iconName: "SparklesIcon",
            badge: "Diário",
          },
        ],
      },
      {
        moduleName: "Agenda",
        badge: "Melhorias",
        features: [
          {
            title: "Quatro visões no celular",
            description:
              "Agenda, Semana, Mês e Ano com navegação simples e detalhes do compromisso ao tocar em um item.",
            iconName: "CalendarDaysIcon",
            badge: "Mobile",
          },
          {
            title: "Sem travamento ao voltar para a Home",
            description:
              "Corrigimos um problema em que a tela ficava sem rolagem depois de sair da Agenda.",
            iconName: "CheckSquare2Icon",
            badge: "Correção",
          },
        ],
      },
    ],
  },
  {
    version: "1.9.0",
    title: "Agenda em Tela Cheia e Sua Semana Mais Organizada",
    subtitle:
      "A agenda agora aproveita toda a tela, a configuração da sua disponibilidade ficou mais simples e o guia de boas-vindas respeita o seu tempo.",
    releaseDate: "23 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Agenda",
        badge: "Novidade",
        features: [
          {
            title: "A agenda ocupa a tela toda",
            description:
              "No computador, mês, semana, dia e ano preenchem o espaço disponível sem rolagem da página. Cada seção tem sua própria rolagem, e o dia de hoje fica sempre destacado.",
            iconName: "CalendarDaysIcon",
            badge: "Desktop",
          },
          {
            title: "Cabeçalho mais enxuto no celular",
            description:
              "Setas e botão Hoje na primeira linha, seguidos de Escalas e Novo; as visões ficam na segunda linha com o filtro em ícone.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
        ],
      },
      {
        moduleName: "Departamentos & Disponibilidade",
        badge: "Melhorias",
        features: [
          {
            title: "Configure sua disponibilidade",
            description:
              "Acesse pelo aviso da Home ou pela página de Departamentos. O editor semanal abre em um painel lateral no computador e em uma gaveta no celular, sem atrapalhar o que você estava fazendo.",
            iconName: "UsersIcon",
            badge: "Escala",
          },
          {
            title: "Guia de boas-vindas em 3 capítulos",
            description:
              "Um tour mais curto e sem formulários obrigatórios: você navega pela Home, entende suas escalas e descobre o app no celular no seu ritmo.",
            iconName: "SparklesIcon",
            badge: "Boas-vindas",
          },
        ],
      },
    ],
  },
  {
    version: "1.8.0",
    title: "Uma Nova Experiência para Organizar Sua Igreja",
    subtitle:
      "Deixamos o OpenMinistry ainda mais leve, organizado e fácil de usar — tanto no computador quanto no celular, para você encontrar tudo com poucos toques.",
    releaseDate: "22 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Navegação e Visual",
        badge: "Novidade",
        features: [
          {
            title: "Menu organizado por áreas da igreja",
            description:
              "Agora tudo fica agrupado de forma simples: Início, Cultos e Escalas, Louvor, Pessoas, Comunicação e Bíblia. No computador, você também pode recolher o menu lateral para ganhar mais espaço na tela.",
            iconName: "LayoutDashboardIcon",
            badge: "Computador",
          },
          {
            title: "Novo botão Explorar no celular",
            description:
              "Ficou muito mais rápido encontrar qualquer área da igreja pelo celular. Toque em Explorar para pesquisar o que precisa ou acessar os atalhos mais usados.",
            iconName: "SmartphoneIcon",
            badge: "Celular",
          },
          {
            title: "Visual mais limpo e sua conta sempre à mão",
            description:
              "Tiramos linhas e caixas desnecessárias para deixar a leitura mais calma e agradável. No computador, basta clicar na sua foto no canto superior para ver seu perfil, trocar de tema ou sair.",
            iconName: "SparklesIcon",
            badge: "Visual",
          },
        ],
      },
      {
        moduleName: "Agenda e Escalas",
        badge: "Melhorado",
        features: [
          {
            title: "Nova Agenda da igreja",
            description:
              "Acompanhe toda a programação por mês, semana, dia, ano ou em lista. Filtrar por tipo de culto ou departamento ficou mais simples, e você identifica rapidamente onde vai servir.",
            iconName: "CalendarDaysIcon",
            badge: "Agenda",
          },
          {
            title: "Equipe separada por departamento",
            description:
              "Ao tocar em um culto ou ensaio na agenda, você vê quem está escalado separado por departamento — como Louvor, Mídia ou Recepção — e quantas vagas ainda faltam preencher.",
            iconName: "UsersIcon",
            badge: "Escalas",
          },
          {
            title: "Escalas, Cultos e Disponibilidade mais claros",
            description:
              "Os filtros de escalas e cultos e a tela de disponibilidade ficaram mais limpos e alinhados, facilitando o planejamento da semana.",
            iconName: "CheckSquare2Icon",
            badge: "Organização",
          },
        ],
      },
      {
        moduleName: "Início e Configurações",
        badge: "Melhorado",
        features: [
          {
            title: "Versículo em destaque ao abrir no celular",
            description:
              "Logo ao abrir o aplicativo no celular, o versículo do dia aparece primeiro para abençoar sua rotina, seguido dos seus próximos compromissos e avisos da igreja.",
            iconName: "HeartHandshakeIcon",
            badge: "Início",
          },
          {
            title: "Configurações reunidas em um só lugar",
            description:
              "Juntamos todas as opções da sua conta e da igreja em uma única tela organizada por temas — perfil, notificações, agenda, equipes e permissões.",
            iconName: "ShieldCheckIcon",
            badge: "Conta e Igreja",
          },
        ],
      },
    ],
  },
  {
    version: "1.7.2",
    title: "Navegação Mais Ágil e Cliques Confiáveis",
    subtitle:
      "Corrigimos a lentidão ao navegar e o travamento de cliques em escalas, músicas e cronogramas, inclusive no app instalado.",
    releaseDate: "20 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Correções",
        badge: "Hotfix",
        features: [
          {
            title: "Navegação mais rápida",
            description:
              "O cabeçalho não executa mais consultas e loaders duplicados a cada navegação. A troca de páginas e as atualizações ficam mais leves.",
            iconName: "SparklesIcon",
            badge: "Performance",
          },
          {
            title: "Cliques confiáveis em escalas e músicas",
            description:
              "Abrir e fechar janelas de escala, música ou cronograma não deixa mais a tela travada — os modais agora usam a mesma camada e respeitam a animação de fechamento.",
            iconName: "CheckSquare2Icon",
            badge: "Interatividade",
          },
        ],
      },
    ],
  },
  {
    version: "1.7.1",
    title: "Correção de Interatividade",
    subtitle:
      "Corrigimos o travamento dos cliques depois de fechar janelas e a troca de abas no formulário de músicas.",
    releaseDate: "20 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Correções",
        badge: "Hotfix",
        features: [
          {
            title: "Cliques voltam a responder",
            description:
              "Ao fechar janelas de avisos, cronograma ou músicas, a tela volta a aceitar cliques na hora — sem precisar recarregar a página.",
            iconName: "CheckSquare2Icon",
            badge: "Interatividade",
          },
          {
            title: "Abas de música funcionando",
            description:
              "Depois de adicionar uma música vinda da internet, as abas de configuração voltam a responder a clique e teclado.",
            iconName: "MusicIcon",
            badge: "Músicas",
          },
        ],
      },
    ],
  },
  {
    version: "1.7.0",
    title: "Uma Home Mais Focada no Seu Dia",
    subtitle:
      "A página inicial agora se organiza em Hoje e Minha Igreja, com o essencial à mão e um header que acompanha você sem roubar espaço.",
    releaseDate: "19 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Início",
        badge: "Novidade",
        features: [
          {
            title: "Abas Hoje e Minha Igreja",
            description:
              "Separe o que precisa de atenção agora do que é da igreja: versículo, próximo evento, avisos, tarefas e aniversariantes de um lado; dados da congregação, eventos e departamentos do outro. Seções sem conteúdo simplesmente não aparecem.",
            iconName: "LayoutDashboardIcon",
            badge: "Home",
          },
          {
            title: "Header que acompanha",
            description:
              "As abas ficam junto das notificações e do avatar no cabeçalho fixo. O indicador preenche a aba ativa e a borda inferior só aparece quando você rola a página.",
            iconName: "BellIcon",
            badge: "Navegação",
          },
          {
            title: "Detalhes da tarefa a um clique",
            description:
              "Clique em uma tarefa na Home para abrir os detalhes, editar, mudar o status ou excluir — sempre de acordo com a sua permissão.",
            iconName: "CheckSquare2Icon",
            badge: "Tarefas",
          },
        ],
      },
      {
        moduleName: "Minha Igreja",
        badge: "Melhorias",
        features: [
          {
            title: "Versículo e avisos em destaque",
            description:
              "O versículo do dia voltou com o gradiente colorido e traz copiar, compartilhar e abrir na Bíblia. Os avisos ficam logo abaixo do próximo evento.",
            iconName: "SparklesIcon",
            badge: "Hoje",
          },
          {
            title: "Departamentos que você serve",
            description:
              "Os cards recuperaram o desenho original, com funções, avatares, contagem de pessoas e líderes. Aniversariantes do mês aparecem apenas quando existe alguém com aniversário no período.",
            iconName: "UsersIcon",
            badge: "Comunidade",
          },
        ],
      },
    ],
  },
  {
    version: "1.6.0",
    title: "Sua agenda no seu calendário",
    subtitle:
      "Assine cultos, ensaios, eventos e escalas com um link que atualiza sozinho no Apple Calendário, Google Agenda ou Outlook.",
    releaseDate: "19 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Agenda & Calendário",
        badge: "Novidade",
        features: [
          {
            title: "Sincronizar com meu calendário",
            description:
              "Em Configurações, gere um link de assinatura e cole no seu aplicativo de calendário. Você escolhe o que entra: cultos, ensaios do seu departamento, eventos e escalas.",
            iconName: "CalendarDaysIcon",
            badge: "Assinatura",
          },
          {
            title: "Atualização automática, sem tempo real",
            description:
              "O calendário consulta o link periodicamente e traz as alterações na próxima consulta. O link pode ser rotacionado ou revogado quando quiser.",
            iconName: "ShieldCheckIcon",
            badge: "Controle",
          },
          {
            title: "Atalho na página da agenda",
            description:
              "O novo grupo de ações reúne criar culto ou evento, criar ensaio, conectar seu calendário e exportar um arquivo .ics.",
            iconName: "SparklesIcon",
            badge: "Agenda",
          },
        ],
      },
    ],
  },
  {
    version: "1.5.0",
    title: "Notas por Seção, Formação da Banda e E-mail de Ensaio Repaginado",
    subtitle:
      "Anote cada trecho da música por departamento, monte a formação da banda e receba lembretes de ensaio com o repertório organizado e o logo da sua igreja.",
    releaseDate: "19 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Músicas & Repertório",
        badge: "Novidade",
        features: [
          {
            title: "Notas por Seção na Cifra e na Letra",
            description:
              "Adicione observações em cada parte da música (introdução, verso, refrão) por departamento. As notas aparecem junto da cifra e da letra e continuam no lugar certo mesmo ao transpor ou editar a música.",
            iconName: "MusicIcon",
            badge: "Notas",
          },
          {
            title: "Formação da Banda por Departamento",
            description:
              "Marque quais funções do departamento a música pede e escolha o departamento direto no painel da música, no formulário e dentro do ensaio.",
            iconName: "UsersIcon",
            badge: "Banda",
          },
        ],
      },
      {
        moduleName: "E-mails & Ensaios",
        badge: "Melhorias",
        features: [
          {
            title: "Lembrete de Ensaio com Repertório Organizado",
            description:
              "O e-mail de lembrete de ensaio agora tem modelo próprio: data, horário e local em linhas separadas e o repertório em lista numerada, uma música por linha.",
            iconName: "BellIcon",
            badge: "E-mail",
          },
          {
            title: "Logo da Igreja nos E-mails",
            description:
              "Quando a igreja tem logo cadastrado, ele aparece no cabeçalho dos e-mails. Sem logo, permanece o selo do OpenMinistry.",
            iconName: "SparklesIcon",
            badge: "Marca",
          },
          {
            title: "Todos os Modelos em E-mails",
            description:
              "A tela de e-mails lista todos os modelos disponíveis, incluindo o Lembrete de Ensaio, com filtro no histórico e envio de teste.",
            iconName: "CheckSquare2Icon",
            badge: "Modelos",
          },
        ],
      },
      {
        moduleName: "Correções",
        badge: "Estabilidade",
        features: [
          {
            title: "Upload de Imagens Funcionando",
            description:
              "A política de segurança do app bloqueava o envio direto ao serviço de arquivos. Logo da igreja, cifras e avatares voltam a subir, com mensagem clara em português quando a rede falhar.",
            iconName: "ShieldCheckIcon",
            badge: "Upload",
          },
          {
            title: "Lembretes de Ensaio Agendados de Verdade",
            description:
              "Correção no agendamento dos lembretes, que podiam ficar pendentes por causa do identificador de deduplicação recusado pelo serviço de filas.",
            iconName: "CalendarDaysIcon",
            badge: "Ensaios",
          },
        ],
      },
    ],
  },
  {
    version: "1.4.0",
    title: "Visão Global de Ensaios, Detalhes no Repertório e Correção Mobile",
    subtitle:
      "Acesso direto a todos os ensaios pelo menu, detalhes completos com Cifra e Letra dentro do ensaio, remoção rápida de músicas e ajustes de navegação no celular.",
    releaseDate: "18 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Ensaios & Repertório",
        badge: "Novidade",
        features: [
          {
            title: "Aba Global de Ensaios no Menu",
            description:
              "Acesse todos os ensaios dos seus departamentos em um único lugar pelo menu lateral ou mobile, com filtro por departamento e separação entre próximos e realizados.",
            iconName: "CalendarDaysIcon",
            badge: "Ensaios",
          },
          {
            title: "Detalhes da Música + Cifra e Letra no Ensaio",
            description:
              "Ao tocar em uma música do repertório do ensaio, veja tom, capo, coleção, tags, BPM e alterne entre Cifra e Letra sem sair da tela, além de remover músicas direto da lista.",
            iconName: "MusicIcon",
            badge: "Repertório",
          },
        ],
      },
      {
        moduleName: "Agenda & Navegação Mobile",
        badge: "Melhorias",
        features: [
          {
            title: "Navegação Inferior Estável e Rótulos Padronizados",
            description:
              "Correção do posicionamento da barra inferior no celular (iOS) e padronização do botão da agenda para Mais detalhes.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.3",
    title: "Cifra Direta no Ensaio e Tela Cheia Enxuta",
    subtitle:
      "Abra a cifra de qualquer música direto do repertório do ensaio e leia com mais espaço no modo tela cheia no celular.",
    releaseDate: "18 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Ensaios & Visualizador de Cifras",
        badge: "Usabilidade & Mobile",
        features: [
          {
            title: "Cifra Acessível Pelo Ensaio",
            description:
              "Clicar em uma música do setlist do ensaio abre a cifra em painel lateral no desktop ou gaveta em tela cheia no celular, mantendo o contexto do ensaio.",
            iconName: "MusicIcon",
            badge: "Ensaios",
          },
          {
            title: "Barra Limpa no Modo Tela Cheia",
            description:
              "O modo tela cheia do visualizador de cifras agora mantém apenas tom, zoom e layout, escondendo botões secundários para dar mais espaço à letra e às cifras.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.2",
    title: "Abas de Departamento Mais Limpas no Mobile",
    subtitle:
      "Barra de navegação dos departamentos simplificada apenas com ícone e rótulo para economizar espaço na tela.",
    releaseDate: "18 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Departamentos & Navegação Mobile",
        badge: "Usabilidade & UI",
        features: [
          {
            title: "Navegação Sem Badges Redundantes",
            description:
              "As abas do departamento agora exibem apenas ícone e nome (Equipe & Funções, Configurações & Acesso e Ensaios), ganhando espaço horizontal no celular enquanto as contagens seguem visíveis na lista e dentro de cada aba.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.1",
    title: "Ajustes de Navegação Mobile e Legendas nos Departamentos",
    subtitle:
      "Rolagem horizontal suave nas abas dos departamentos em telas mobile e legendas descritivas nos contadores de membros, funções e ensaios.",
    releaseDate: "18 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Departamentos & Navegação Mobile",
        badge: "Usabilidade & UI",
        features: [
          {
            title: "Abas Adaptadas para Telas Pequenas",
            description:
              "A barra de abas do departamento agora conta com rolagem horizontal suave no celular, garantindo que a aba de Ensaios e outras abas não fiquem cortadas na tela.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
          {
            title: "Contadores Autodescritivos",
            description:
              "Os indicadores das abas agora exibem legendas completas com contagem no singular e plural (ex.: 7 pessoas · 5 funções, 6 recursos, 0 ensaios).",
            iconName: "UsersIcon",
            badge: "Acessibilidade",
          },
        ],
      },
    ],
  },
  {
    version: "1.3.0",
    title: "Módulo de Ensaios por Departamento",
    subtitle:
      "Planeje ensaios dentro dos departamentos com setlist organizado, vínculo opcional a eventos do calendário e lembretes automáticos para a equipe.",
    releaseDate: "18 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Ensaios por Departamento",
        badge: "Novo Módulo",
        features: [
          {
            title: "Ensaios Opt-in no Departamento",
            description:
              "Ative o módulo de Ensaios em cada departamento para gerenciar datas, horários, local e observações sem poluir a agenda geral.",
            iconName: "CalendarDaysIcon",
            badge: "Novo",
          },
          {
            title: "Repertório e Setlist do Ensaio",
            description:
              "Selecione e ordene as músicas que serão passadas no ensaio com busca por tom, BPM e tags, além de notas por faixa.",
            iconName: "MusicIcon",
            badge: "Setlist",
          },
          {
            title: "Alertas Configuráveis e Lembretes Push",
            description:
              "Defina regras de antecedência por departamento (ex.: 2 dias antes e 2 horas antes) para avisar automaticamente os membros via notificação no app e Push.",
            iconName: "BellIcon",
            badge: "Lembretes",
          },
          {
            title: "Integração com Eventos e Calendário",
            description:
              "Vincule ensaios a eventos específicos, acompanhe badges de ensaio nas visões do calendário e acesse permissões granulares por perfil.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.4",
    title: "Push do PWA Sincronizado e Lembrete Diário do Felicitômetro",
    subtitle:
      "Diagnóstico e re-sincronização automática das notificações push no PWA, junto com o lembrete diário do Felicitômetro às 08:00.",
    releaseDate: "17 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Notificações Push & Felicitômetro",
        badge: "PWA & Lembretes",
        features: [
          {
            title: "Diagnóstico e Sincronização Automática no PWA",
            description:
              "Diagnóstico de notificações push nas configurações e re-sincronização automática do aparelho com o servidor quando a chave de envio mudar ou a inscrição se perder.",
            iconName: "BellIcon",
            badge: "Push",
          },
          {
            title: "Lembrete Diário do Felicitômetro às 08:00",
            description:
              "Aviso no app para ativar o lembrete diário das 08:00 do Felicitômetro no PWA e envio diário ajustado ao horário de Brasília sem repetições.",
            iconName: "HeartHandshakeIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.3",
    title: "Login Mais Seguro e Conta Protegida",
    subtitle:
      "Melhorias na proteção do acesso à sua conta, com reconhecimento mais preciso do aparelho e do navegador usados no login.",
    releaseDate: "16 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Segurança & Autenticação",
        badge: "Plataforma & Acesso",
        features: [
          {
            title: "Acesso Protegido em Todos os Aparelhos",
            description:
              "O sistema agora reconhece com mais precisão o aparelho e o navegador usados no seu login, reforçando a proteção da conta contra acessos indevidos.",
            iconName: "ShieldCheckIcon",
            badge: "Segurança",
          },
          {
            title: "Entrada na Conta Sem Interrupções",
            description:
              "Entrar na sua conta funciona de forma consistente no celular e no computador, com a proteção de acesso sempre ativa.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.2",
    title: "Tarefas Mais Fluidas no Celular, Privacidade Reforçada e Estabilidade",
    subtitle:
      "Correção da rolagem e organização dos botões nas gavetas de tarefas no celular, além de melhorias de privacidade, segurança e estabilidade.",
    releaseDate: "16 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Módulo de Tarefas & Demandas",
        badge: "Mobile & Usabilidade",
        features: [
          {
            title: "Rolagem Livre nos Detalhes e Formulários no Celular",
            description:
              "Corrigida a rolagem interna das gavetas de tarefas no celular para ler toda a descrição, prazos e responsáveis com conforto, sem o toque arrastar a janela por engano.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
          {
            title: "Botões Organizados Sem Apertar o Conteúdo",
            description:
              "Ações secundárias (Histórico e Excluir) passaram para o final da rolagem da tarefa no celular, mantendo o rodapé limpo com as ações principais sempre acessíveis.",
            iconName: "CheckSquare2Icon",
          },
        ],
      },
      {
        moduleName: "Privacidade, Segurança & Estabilidade",
        badge: "Infra & Qualidade",
        features: [
          {
            title: "Proteção de Dados Pessoais na Telemetria",
            description:
              "Registros de diagnóstico e gravações de sessão agora mascaram automaticamente textos, e-mails e dados sensíveis antes de qualquer envio.",
            iconName: "ShieldCheckIcon",
          },
          {
            title: "Carregamento Mais Limpo e Rotas Estáveis",
            description:
              "Imagens do tutorial inicial ajustadas para diferentes tamanhos de tela e aprimoramentos internos de roteamento e autenticação.",
            iconName: "SparklesIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.1",
    title: "Escalas Mais Fluidas no Celular, Gestão de Cultos e Modelos de Liturgia",
    subtitle:
      "Gavetas deslizantes para escalação rápida e compartilhamento em smartphones, modelos reutilizáveis de liturgia e piso tipográfico aprimorado.",
    releaseDate: "15 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Módulo de Escalas, Cultos & Cronograma",
        badge: "Usabilidade & Mobile",
        features: [
          {
            title: "Escalação Rápida e Diálogos em Gaveta (Drawer)",
            description:
              "Modais de escalação rápida de voluntários, compartilhamento público do plano de culto e exclusão segura agora abrem como gavetas deslizantes no celular, ideais para o manuseio rápido no templo.",
            iconName: "CalendarDaysIcon",
            badge: "Mobile",
          },
          {
            title: "Modelos Reutilizáveis de Liturgia",
            description:
              "Salve e aplique ordens de culto completas com diálogos adaptados e confirmações seguras, agilizando o planejamento semanal da equipe ministerial.",
            iconName: "SparklesIcon",
          },
          {
            title: "Legibilidade e Piso Tipográfico Refinado",
            description:
              "Fontes ajustadas para no mínimo 11px em badges de sobretempo, cifras musicais, tons e blocos de calendário, garantindo clareza para equipes técnicas e pastorais.",
            iconName: "SmartphoneIcon",
          },
          {
            title: "Arquitetura Centralizada e Mais Rápida",
            description:
              "Eliminação de código redundante e centralização dos componentes de eventos, garantindo transições mais fluidas e carregamento ágil.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.2.0",
    title: "Experiência Mobile, Acessibilidade e Integração WhatsApp",
    subtitle:
      "Gavetas deslizantes e diálogos responsivos em smartphones, tipografia aprimorada, tela sempre ativa no louvor, máscaras de telefone e integração com WhatsApp.",
    releaseDate: "15 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Músicas & Repertório de Louvor",
        badge: "Novo",
        features: [
          {
            title: "Tela Sempre Ativa no Louvor (Wake Lock)",
            description:
              "A tela do dispositivo não bloqueia nem apaga durante os ensaios e cultos, garantindo leitura ininterrupta das letras e cifras.",
            iconName: "MusicIcon",
            badge: "Palco & Ensaio",
          },
          {
            title: "Tamanho de Fonte Dinâmico e Atalhos",
            description:
              "Ajuste rápido do tamanho do texto das cifras na barra superior e atalhos práticos de teclado para navegação veloz entre canções.",
            iconName: "MusicIcon",
          },
          {
            title: "Indicador de Recência de Músicas",
            description:
              "Destaque visual para canções tocadas recentemente no repertório, auxiliando a equipe a diversificar as seleções musicais.",
            iconName: "SparklesIcon",
          },
        ],
      },
      {
        moduleName: "Departamentos & Ministérios",
        badge: "Acessibilidade",
        features: [
          {
            title: "Diálogos e Confirmações Responsivas",
            description:
              "Modais de edição, liderança e confirmações de exclusão adaptam-se automaticamente como gavetas inferiores deslizantes no celular e caixas elegantes no computador.",
            iconName: "UsersIcon",
          },
          {
            title: "Permissões e Papéis Humanizados",
            description:
              "Linguagem pastoral clara para entender e atribuir responsabilidades e permissões de acesso aos líderes de cada ministério.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
      {
        moduleName: "Painel Inicial & Membros",
        badge: "Cuidado Pastoral",
        features: [
          {
            title: "Parabéns por WhatsApp com 1 Toque",
            description:
              "Envio de mensagens calorosas de aniversário diretamente para o WhatsApp do aniversariante com sanitização automática do número.",
            iconName: "HeartHandshakeIcon",
          },
          {
            title: "Versículo do Dia Adaptativo",
            description:
              "Reflexão bíblica diária com leitura responsiva e confortável em qualquer tamanho de tela.",
            iconName: "SparklesIcon",
          },
        ],
      },
      {
        moduleName: "Autenticação, Convites & Onboarding",
        badge: "Usabilidade",
        features: [
          {
            title: "Anel de Conclusão de Cadastro em SVG",
            description:
              "Indicador de progresso ministerial 100% suave e contínuo, sem cortes ou imperfeições de renderização.",
            iconName: "SparklesIcon",
          },
          {
            title: "Máscara Dinâmica de Telefone e Acessibilidade",
            description:
              "Formatação automática de telefone padrão brasileiro (DD) 99999-9999 nos convites, botão acessível de exibir senha e alvos de toque confortáveis.",
            iconName: "SmartphoneIcon",
          },
        ],
      },
      {
        moduleName: "Avisos, Notificações & WhatsApp",
        badge: "Comunicação",
        features: [
          {
            title: "Detalhes de Mensagens e Logs em Gaveta Mobile",
            description:
              "Consulta completa dos detalhes de avisos e mensagens de WhatsApp em gavetas deslizantes nos smartphones.",
            iconName: "BellIcon",
          },
          {
            title: "Comunicação Humanizada e Prevenção de Falhas",
            description:
              "Substituição de termos técnicos por identificadores intuitivos, trava preventiva contra envios sem canais selecionados e confirmação de leitura ao vivo.",
            iconName: "SmartphoneIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.5",
    title: "Tarefas Mais Seguras, Rápidas e Adaptadas para Todo Dispositivo",
    subtitle:
      "Reforço de privacidade nas tarefas pessoais, criação rápida com prazos práticos, lembretes no horário exato e navegação mais estável.",
    releaseDate: "13 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Módulo de Tarefas & Demandas",
        badge: "Aprimoramento",
        features: [
          {
            title: "Privacidade e Permissões Mais Seguras",
            description:
              "Tarefas pessoais agora permanecem estritamente privadas entre quem criou e quem recebeu a tarefa, sem aparecer para terceiros. Atividades de departamentos e da igreja também respeitam o papel de líderes e membros.",
            iconName: "ShieldCheckIcon",
            badge: "Segurança",
          },
          {
            title: "Criação Rápida, Datas e Prazos Precisos",
            description:
              "Adicione tarefas em segundos com a nova barra rápida, escolha prazos com um toque (Hoje, Amanhã ou Próximo domingo), veja repetições em português claro e tenha horários sempre fiéis ao seu fuso horário.",
            iconName: "CheckSquare2Icon",
          },
          {
            title: "Visualizações Mais Claras e Responsivas",
            description:
              "Lista, quadro de status e tabela agora trazem progresso resumido das entregas individuais da equipe, cartões dedicados no celular, alteração direta de status nos detalhes e confirmação segura antes de excluir.",
            iconName: "KanbanIcon",
          },
          {
            title: "Lembretes Pontuais e Atalhos Diretos",
            description:
              "Os lembretes respeitam o horário configurado nas recorrências e levam diretamente para a tarefa ao abrir a notificação, além de exibir o histórico de alterações com nomes legíveis de pessoas e departamentos.",
            iconName: "BellIcon",
          },
        ],
      },
      {
        moduleName: "Estabilidade & Navegação",
        badge: "Plataforma",
        features: [
          {
            title: "Navegação Protegida contra Extensões",
            description:
              "Falhas isoladas causadas por extensões externas do navegador (como gerenciadores de senhas) deixam de interromper a tela enquanto você usa o sistema.",
            iconName: "SparklesIcon",
          },
          {
            title: "Caminhos de Navegação Completos",
            description:
              "Os indicadores de localização no topo da tela agora exibem nomes claros em português para Tarefas, Avisos, Calendário e Processos em segundo plano.",
            iconName: "LayoutDashboardIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.4",
    title: "Personalização de Funções por Evento e Escalas Sob Medida",
    subtitle:
      "Defina exatamente quais funções de cada departamento atuam em cada culto ou evento, com suporte a séries recorrentes e ajustes independentes.",
    releaseDate: "13 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Módulo de Cultos, Eventos & Escalas",
        badge: "Novidade",
        features: [
          {
            title: "Funções Personalizadas por Evento",
            description:
              "Agora você pode escolher exatamente quais funções de cada departamento serão necessárias para cada culto. Por exemplo, no ministério de Mídia, é possível ativar apenas Projeção e Transmissão ao vivo em um culto, sem exigir funções não utilizadas.",
            iconName: "CalendarDaysIcon",
            badge: "Novo",
          },
          {
            title: "Séries Recorrentes Flexíveis",
            description:
              "Ao criar cultos recorrentes, as funções escolhidas são aplicadas a todas as ocorrências. Se um culto específico precisar de uma formação diferente, você pode editar apenas aquele encontro sem afetar os outros.",
            iconName: "UsersIcon",
          },
          {
            title: "Escalas e Cobertura Inteligentes",
            description:
              "O editor de escalas agora exibe apenas as funções ativas do evento. Os indicadores de cobertura calculam o preenchimento sem cobrar vagas desnecessárias, e funções desmarcadas são limpas com segurança.",
            iconName: "CheckSquare2Icon",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.1",
    title: "Aprimoramentos de Usabilidade Mobile e Escalas",
    subtitle: "Melhorias de navegação em dispositivos móveis no módulo de Tarefas, menus em gaveta e ajustes visuais nas Escalas.",
    releaseDate: "12 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Módulo de Tarefas & Demandas",
        badge: "Melhorias Mobile",
        features: [
          {
            title: "Ações em Gaveta no Celular",
            description:
              "Ao tocar nas opções de qualquer tarefa no celular, as ações agora abrem em uma gaveta inferior espaçosa e fácil de usar, em vez de pequenos menus flutuantes.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
          {
            title: "Reordenação com Toque Longo",
            description:
              "Reorganize suas tarefas com facilidade tocando e segurando no próprio item, com uma experiência de arrastar e soltar muito mais intuitiva e sem botões confusos.",
            iconName: "CheckSquare2Icon",
          },
          {
            title: "Histórico de Auditoria Responsivo",
            description:
              "O histórico completo de alterações das tarefas agora conta com visualização adaptada para telas móveis, garantindo transparência em qualquer dispositivo.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
      {
        moduleName: "Módulo de Escalas & Voluntários",
        badge: "Ajuste Visual",
        features: [
          {
            title: "Visualização Fluida de Cobertura",
            description:
              "Os cartões de cobertura por departamento foram aprimorados para evitar qualquer corte ou vazamento lateral na tela do celular, com quebra harmoniosa de datas e funções.",
            iconName: "CalendarDaysIcon",
          },
        ],
      },
    ],
  },
  {
    version: "1.1.0",
    title: "Módulo de Tarefas & Gestão de Produtividade",
    subtitle: "Organize seus afazeres pessoais, rotinas de estudo e delegue demandas ministeriais para equipes e departamentos.",
    releaseDate: "12 de novembro de 2026",
    moduleGroups: [
      {
        moduleName: "Módulo de Tarefas & Demandas",
        badge: "Novo Módulo",
        features: [
          {
            title: "Nova Gestão de Afazeres",
            description:
              "Crie tarefas pessoais ou delegue para departamentos e membros da igreja, com prioridades, prazos, datas e links anexos.",
            iconName: "CheckSquare2Icon",
            badge: "Novo",
          },
          {
            title: "Widget de Tarefas na Home",
            description:
              "Acompanhe suas tarefas do dia e conclua afazeres com checkbox interativo em tempo real diretamente da tela inicial.",
            iconName: "LayoutDashboardIcon",
            badge: "Destaque",
          },
          {
            title: "Múltiplas Visualizações",
            description:
              "Alterne dinamicamente entre Lista focada de afazeres, Quadro Kanban por status e Tabela completa para acompanhar seu fluxo.",
            iconName: "KanbanIcon",
          },
          {
            title: "Experiência Mobile com Gaveta (Drawer)",
            description:
              "Formulários e detalhes adaptados em gavetas inferiores fluidas e quadro Kanban com rolagem horizontal suave no celular.",
            iconName: "SmartphoneIcon",
            badge: "Mobile",
          },
          {
            title: "Notificações & Histórico de Auditoria",
            description:
              "Receba notificações push instantâneas quando uma tarefa for atribuída a você e consulte o histórico transparente de cada alteração.",
            iconName: "BellIcon",
          },
        ],
      },
      {
        moduleName: "Módulo de Músicas & Repertório",
        badge: "Aprimorado",
        features: [
          {
            title: "Transposer de Tons e Cifras",
            description:
              "Transposição automática de tom e cifras musicais com suporte a acordes invertidos, notas de baixo e capotraste.",
            iconName: "MusicIcon",
          },
          {
            title: "Streaming e Links de Ensaio",
            description:
              "Acesso rápido a links de busca no YouTube, YouTube Music e Spotify para preparação da equipe de louvor.",
            iconName: "SparklesIcon",
          },
        ],
      },
      {
        moduleName: "Cuidado Pastoral & Plataforma",
        badge: "Geral",
        features: [
          {
            title: "Termômetro Pastoral & Felicitômetro",
            description:
              "Visão consolidada do bem-estar emocional e espiritual da liderança e voluntários da igreja.",
            iconName: "HeartHandshakeIcon",
          },
          {
            title: "Navegação Rápida & PWA",
            description:
              "Navegação fluida sem recarregar a página e suporte completo a instalação como aplicativo no celular ou computador.",
            iconName: "ShieldCheckIcon",
          },
        ],
      },
    ],
  },
];
