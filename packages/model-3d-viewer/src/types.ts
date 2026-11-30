export type Model3DOption = {
  id: string;
  label: string;
  glbUrl: string;
};

export type Model3DViewerProps = {
  /** Duas (ou mais) opções de modelo `.glb` para comparar. */
  models: Model3DOption[];
  /** Índice inicial selecionado (padrão: 0). */
  initialSelectedIndex?: number;
  /** Chamado quando o usuário aprova o modelo em tela. */
  onApprove?: (modelId: string) => void;
  /** Texto do botão de aprovação. */
  approveLabel?: string;
  className?: string;
  /** Altura do canvas (CSS). Padrão: 360px. */
  canvasHeight?: string | number;
};
