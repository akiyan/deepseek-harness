/** Copy for the browser-local mobile Enter preference. */
export const MOBILE_ENTER_LOCALES = {
  en: {
    title: 'Mobile Enter key',
    summary: 'Choose what Enter does in the message box on phones and tablets.',
    toggle: 'Send with Enter',
    description: 'When off, Enter adds a line break. Use the Send button to send. This setting applies only to this browser.',
    saveFailed: 'Could not save this preference. Try again.',
  },
  ja: {
    title: 'スマホの改行キー',
    summary: 'スマホやタブレットのメッセージ入力欄で、改行キーの動作を切り替えます。',
    toggle: '改行キーで送信',
    description: 'オフの場合、改行キーは改行するだけです。送信には送信ボタンを使います。この設定はこのブラウザーにのみ適用されます。',
    saveFailed: '設定を保存できませんでした。もう一度お試しください。',
  },
  zh: {
    title: '移动设备上的回车键',
    summary: '选择在手机和平板的消息输入框中按回车键时的行为',
    toggle: '按回车键发送',
    description: '关闭时，回车键只换行，请用发送按钮发送消息。此设置仅适用于当前浏览器',
    saveFailed: '未能保存此设置，请重试',
  },
  de: {
    title: 'Eingabetaste auf Mobilgeräten',
    summary: 'Lege fest, was die Eingabetaste im Nachrichtenfeld auf Smartphones und Tablets macht.',
    toggle: 'Mit der Eingabetaste senden',
    description: 'Ist die Option aus, fügt die Eingabetaste einen Zeilenumbruch ein. Verwende zum Senden die Schaltfläche. Diese Einstellung gilt nur für diesen Browser.',
    saveFailed: 'Die Einstellung konnte nicht gespeichert werden. Versuche es erneut.',
  },
  es: {
    title: 'Tecla Intro en móviles',
    summary: 'Elige qué hace Intro en el cuadro de mensajes de teléfonos y tabletas.',
    toggle: 'Enviar con Intro',
    description: 'Si está desactivada, Intro añade un salto de línea. Usa el botón Enviar para enviar. Este ajuste solo se aplica a este navegador.',
    saveFailed: 'No se pudo guardar este ajuste. Inténtalo de nuevo.',
  },
  fr: {
    title: 'Touche Entrée sur mobile',
    summary: 'Choisissez le rôle de la touche Entrée dans la zone de message sur téléphone et tablette.',
    toggle: 'Envoyer avec Entrée',
    description: 'Si cette option est désactivée, Entrée ajoute un saut de ligne. Utilisez le bouton Envoyer pour envoyer le message. Ce réglage ne vaut que pour ce navigateur.',
    saveFailed: 'Impossible d’enregistrer ce réglage. Réessayez.',
  },
  pt: {
    title: 'Tecla Enter em dispositivos móveis',
    summary: 'Escolha o que a tecla Enter faz no campo de mensagem em celulares e tablets.',
    toggle: 'Enviar com Enter',
    description: 'Quando a opção está desativada, Enter insere uma quebra de linha. Use o botão Enviar para enviar. Esta configuração só se aplica a este navegador.',
    saveFailed: 'Não foi possível salvar esta configuração. Tente novamente.',
  },
  ru: {
    title: 'Клавиша Enter на мобильных устройствах',
    summary: 'Выберите, что делает клавиша Enter в поле сообщения на телефонах и планшетах.',
    toggle: 'Отправлять клавишей Enter',
    description: 'Если настройка выключена, Enter добавляет новую строку. Для отправки используйте кнопку отправки. Настройка действует только в этом браузере.',
    saveFailed: 'Не удалось сохранить настройку. Попробуйте ещё раз.',
  },
} as const
