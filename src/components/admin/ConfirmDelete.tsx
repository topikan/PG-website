"use client";

import Modal from "../Modal";

// Подтверждение удаления в админке — отдельным окном, с понятными кнопками (чтобы не удалить случайно)
export default function ConfirmDelete({ what, note, onYes, onNo }: { what: string; note?: string; onYes: () => void; onNo: () => void }) {
  return (
    <Modal title="Удалить?" onClose={onNo} className="modal--confirm">
      <p className="confirm__q">
        Удалить <b>{what}</b>?
      </p>
      {note && <p className="confirm__note">{note}</p>}
      <div className="confirm__btns">
        <button className="btn btn--ghost" onClick={onNo} data-autofocus>
          Нет, не удалять
        </button>
        <button className="btn btn--red" onClick={onYes}>
          Да, удалить
        </button>
      </div>
    </Modal>
  );
}
