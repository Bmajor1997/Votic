import { SelectionBar } from "../components/SelectionBar";
import { DOCUMENT_NOUN, useDocumentSelection } from "./useDocumentSelection";

type Selection = ReturnType<typeof useDocumentSelection>;

/** The bar for choosing documents: Select all, Delete and Cancel. */
export function DocumentSelectionBar({ selection, total }: { selection: Selection; total: number }) {
  if (!selection.selecting) return null;
  return (
    <SelectionBar
      count={selection.selectedIds.length}
      total={total}
      noun={DOCUMENT_NOUN}
      prompt="Choose documents to delete"
      on_toggle_all={selection.toggle_all}
      on_delete={selection.confirm_delete}
      on_cancel={selection.cancel}
    />
  );
}
