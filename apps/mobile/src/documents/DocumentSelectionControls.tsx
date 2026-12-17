import { SelectButton } from "../components/SelectButton";
import { SelectionBar } from "../components/SelectionBar";
import { DOCUMENT_NOUN, useDocumentSelection } from "./useDocumentSelection";

type Selection = ReturnType<typeof useDocumentSelection>;

/** "Select" beside the library count, shown while there are documents to choose and nothing is being chosen. */
export function DocumentSelectButton({ selection, count }: { selection: Selection; count: number }) {
  if (!count || selection.selecting) return null;
  return (
    <SelectButton
      accessibilityLabel="Select documents"
      accessibilityHint="Choose one, several, or all documents to delete"
      on_press={selection.start}
    />
  );
}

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
