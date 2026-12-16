import { useI18n } from '../lib/i18n';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { periods, icons } from './pulse';
import { X } from 'lucide-react';
import { api, explain, type Category, type Entry, type Habit, type Overview } from '../api/client';

export type EditorState =
  | { kind: 'habit'; habit?: Habit }
  | { kind: 'category'; category?: Category }
  | { kind: 'record' | 'amount' | 'archive'; habit: Habit }
  | { kind: 'remove'; habit: Habit; entry: Entry }
  | { kind: 'deleteCategory'; category: Category };
export type Feedback = { message: string; undo?: { habitId: number; entryId: number } };
class FormProblem extends Error {}
const colors = [
  ['#8DBB96', 'Verde'],
  ['#E8B45A', 'Âmbar'],
  ['#7FB9D4', 'Azul'],
  ['#B49DD9', 'Lilás'],
  ['#E6A18F', 'Coral'],
  ['#ADB4BF', 'Cinza'],
] as const;

export function Editor({
  state,
  data,
  onClose,
  onSaved,
}: {
  state: EditorState;
  data: Overview;
  onClose: () => void;
  onSaved: (feedback: Feedback) => void;
}) {
  const { t, humanDate, numberText, days } = useI18n();
  const edited = state.kind === 'habit' ? state.habit : undefined;
  const [icon, setIcon] = useState(edited?.icon ?? 'auto');
  const [measured, setMeasured] = useState(!!edited?.goal);
  const dialog = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const titleId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryChoice, setCategoryChoice] = useState(
    state.kind === 'habit' ? String(state.habit?.categoryId ?? data.categories[0]?.id ?? 'new') : 'new',
  );
  const [frequency, setFrequency] = useState(
    state.kind === 'habit' && state.habit?.daysPerWeek !== undefined && state.habit.daysPerWeek < 7
      ? 'weekly'
      : 'daily',
  );
  const [color, setColor] = useState(
    state.kind === 'category' && state.category ? state.category.color : colors[0][0],
  );
  const newCategory = useRef<Category | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.querySelector<HTMLElement>('[data-initial-focus]')?.focus();
    return () => {
      element?.close();
    };
  }, []);
  const title =
    state.kind === 'habit'
      ? state.habit
        ? t('Editar hábito')
        : t('Novo hábito')
      : state.kind === 'category'
        ? state.category
          ? t('Editar categoria')
          : t('Nova categoria')
        : state.kind === 'amount'
          ? t('Registrar quantidade')
          : state.kind === 'record'
            ? t('Registrar em outra data')
            : state.kind === 'archive'
              ? t('Arquivar hábito?')
              : state.kind === 'remove'
                ? t('Remover registro?')
                : t('Excluir categoria?');
  const confirm =
    state.kind === 'archive'
      ? t('Arquivar')
      : state.kind === 'remove'
        ? t('Remover')
        : state.kind === 'deleteCategory'
          ? t('Excluir')
          : state.kind === 'record'
            ? t('Salvar registro')
            : state.kind === 'habit' && !state.habit
              ? t('Criar hábito')
              : t('Salvar');
  function validateField(field: EventTarget) {
    if (!(field instanceof HTMLInputElement)) return;
    const { validity, min, max, type } = field;
    if (validity.valueMissing) field.setCustomValidity(t('Preencha este campo.'));
    else if (validity.rangeUnderflow || validity.rangeOverflow) {
      const below = validity.rangeUnderflow;
      const limit = below ? min : max;
      const message =
        type === 'date'
          ? t(below ? 'Escolha uma data a partir de' : 'Escolha uma data até') + ' ' + humanDate(limit)
          : t(below ? 'Use um valor a partir de' : 'Use um valor de até') + ' ' + numberText(Number(limit));
      field.setCustomValidity(message + '.');
    } else
      field.setCustomValidity(
        type === 'number' ? t('Digite um número válido.') : t('Confira o valor deste campo.'),
      );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    setError(null);
    busy.current = true;
    setPending(true);
    try {
      let feedback: Feedback;
      switch (state.kind) {
        case 'habit': {
          const name = value('name');
          if (!name) throw new FormProblem(t('Digite um nome para o hábito.'));
          if (measured && !value('unit')) throw new FormProblem(t('Informe a unidade da meta.'));
          let categoryId = Number(categoryChoice);
          if (categoryChoice === 'new') {
            const categoryName = value('categoryName');
            if (!categoryName) throw new FormProblem(t('Digite um nome para a nova categoria.'));
            const existing = data.categories.find(
              (category) => category.name.toLocaleLowerCase('pt-BR') === categoryName.toLocaleLowerCase('pt-BR'),
            );
            if (existing) categoryId = existing.id;
            else {
              if (newCategory.current?.name !== categoryName)
                newCategory.current = await api.createCategory({ name: categoryName, color: colors[0][0] });
              categoryId = newCategory.current.id;
            }
          }
          const input = {
            name,
            categoryId,
            period: value('period'),
            icon,
            reminder: value('reminder') || null,
            goal: measured ? Number(value('goal')) : null,
            unit: measured ? value('unit') : null,
            daysPerWeek: frequency === 'daily' ? 7 : Number(value('daysPerWeek')),
          };
          if (state.habit) await api.updateHabit(state.habit.id, input);
          else await api.createHabit(input);
          feedback = {
            message: state.habit
              ? t('Hábito atualizado.')
              : t('Hábito criado. Você já pode registrar quando fizer.'),
          };
          break;
        }
        case 'category': {
          const name = value('name');
          if (!name) throw new FormProblem(t('Digite um nome para a categoria.'));
          if (state.category) await api.updateCategory(state.category.id, { name, color });
          else await api.createCategory({ name, color });
          feedback = { message: state.category ? t('Categoria atualizada.') : t('Categoria criada.') };
          break;
        }
        case 'amount':
        case 'record': {
          const amount = Number(value('amount')) || undefined;
          if (state.kind === 'amount' && (amount ?? 0) <= (state.habit.todayEntry?.amount ?? 0))
            throw new FormProblem(t('Informe um total maior que o registrado hoje.'));
          const result = await api.record(state.habit.id, {
            amount,
            date: value('date') || data.today,
            message: value('message') || undefined,
          });
          feedback = result.updated
            ? { message: t('Quantidade atualizada.') }
            : result.created
              ? {
                  message: result.queued ? t('Salvo neste dispositivo para envio.') : t('Registro salvo.'),
                  undo: { habitId: state.habit.id, entryId: result.entryId },
                }
              : { message: t('Esse hábito já tem um registro nesta data.') };
          break;
        }
        case 'archive':
          await api.updateHabit(state.habit.id, { active: false });
          feedback = { message: t('Hábito arquivado. O histórico continua disponível.') };
          break;
        case 'remove':
          await api.removeEntry(state.habit.id, state.entry.id);
          feedback = { message: t('Registro removido.') };
          break;
        case 'deleteCategory':
          await api.deleteCategory(state.category.id);
          feedback = { message: t('Categoria excluída.') };
          break;
      }
      onSaved(feedback);
    } catch (err) {
      setError(err instanceof FormProblem ? err.message : explain(err, t));
    } finally {
      setPending(false);
      busy.current = false;
    }
  }
  const destructive = state.kind === 'remove' || state.kind === 'deleteCategory';
  const formFields = state.kind === 'habit' || state.kind === 'category' || state.kind === 'record';
  return (
    <dialog
      ref={dialog}
      className="editor"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy.current) onClose();
      }}
    >
      <header className="editor-header">
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" aria-label={t('Fechar')} disabled={pending} onClick={onClose}>
          <X size={23} />
        </button>
      </header>
      <form
        onSubmit={submit}
        aria-busy={pending || undefined}
        onInvalid={(e) => validateField(e.target)}
        onInput={(e) => {
          if (e.target instanceof HTMLInputElement) e.target.setCustomValidity('');
        }}
      >
        {state.kind === 'habit' && (
          <>
            <label className="field">
              {t('Nome do hábito')}
              <input
                name="name"
                maxLength={80}
                required
                data-initial-focus
                defaultValue={state.habit?.name}
                placeholder={t('Ex.: Ler duas páginas')}
              />
            </label>
            {data.categories.length > 0 && (
              <div className="field">
                <label htmlFor="habit-category-choice">{t('Categoria')}</label>
                <select
                  id="habit-category-choice"
                  value={categoryChoice}
                  onChange={(event) => setCategoryChoice(event.target.value)}
                >
                  {data.categories.map((category) => (
                    <option value={category.id} key={category.id}>
                      {category.name}
                    </option>
                  ))}
                  <option value="new">{t('Criar categoria…')}</option>
                </select>
              </div>
            )}
            {categoryChoice === 'new' && (
              <label className="field">
                {t('Nome da categoria')}
                <input
                  name="categoryName"
                  defaultValue={data.categories.length ? '' : t('Pessoal')}
                  maxLength={60}
                  required
                  placeholder={t('Ex.: Saúde')}
                />
              </label>
            )}
            <fieldset className="colors">
              <legend>{t('Ícone')}</legend>
              <div className="icon-grid">
                {Object.entries(icons).map(([key, [Icon, label]]) => (
                  <button
                    type="button"
                    title={t(label)}
                    aria-label={t(label)}
                    aria-pressed={key === icon}
                    key={key}
                    onClick={() => setIcon(key)}
                  >
                    <Icon size={19} />
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="pair">
              <label className="field">
                {t('Período')}
                <select name="period" defaultValue={edited?.period ?? 'any'}>
                  {Object.entries(periods).map(([key, label]) => (
                    <option key={key} value={key}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t('Lembrete')}
                <input name="reminder" type="time" defaultValue={edited?.reminder ?? ''} />
              </label>
            </div>
            <span className="field-hint">
              {t('Ative as notificações em Organizar. Os lembretes funcionam com o app aberto.')}
            </span>
            <div className="field">
              <label htmlFor="habit-frequency">{t('Frequência')}</label>
              <select
                id="habit-frequency"
                value={frequency}
                onChange={(event) => setFrequency(event.target.value)}
              >
                <option value="daily">{t('Todo dia')}</option>
                <option value="weekly">{t('Alguns dias por semana')}</option>
              </select>
            </div>
            {frequency === 'weekly' && (
              <div className="field">
                <label htmlFor="habit-weekly-days">{t('Dias por semana')}</label>
                <select
                  id="habit-weekly-days"
                  aria-describedby="habit-weekly-help"
                  name="daysPerWeek"
                  defaultValue={state.habit && state.habit.daysPerWeek < 7 ? state.habit.daysPerWeek : 3}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option value={n} key={n}>
                      {n} {days(n)}
                    </option>
                  ))}
                </select>
                <span id="habit-weekly-help" className="field-hint">
                  {t('Escolha os dias conforme sua rotina. A semana vai de segunda a domingo.')}
                </span>
              </div>
            )}
            <label className="flex">
              <input type="checkbox" checked={measured} onChange={(e) => setMeasured(e.target.checked)} />{' '}
              {t('Medir quantidade por dia')}
            </label>
            {measured && (
              <div className="pair">
                <label className="field">
                  {t('Meta')}
                  <input
                    type="number"
                    name="goal"
                    min="0.001"
                    max="1000000000"
                    step="any"
                    required
                    defaultValue={edited?.goal ?? 30}
                  />
                </label>
                <label className="field">
                  {t('Unidade')}
                  <input
                    name="unit"
                    defaultValue={edited?.unit ?? ''}
                    maxLength={20}
                    required
                    placeholder={t('min, km, ml…')}
                  />
                </label>
              </div>
            )}
          </>
        )}
        {state.kind === 'category' && (
          <>
            <label className="field">
              {t('Nome da categoria')}
              <input
                name="name"
                maxLength={60}
                required
                data-initial-focus
                defaultValue={state.category?.name}
                placeholder={t('Ex.: Criatividade')}
              />
            </label>
            <fieldset className="colors">
              <legend>{t('Cor')}</legend>
              <div className="swatches">
                {colors.map(([hex, name]) => (
                  <label key={hex}>
                    <input
                      type="radio"
                      name="color"
                      checked={color.toUpperCase() === hex}
                      onChange={() => setColor(hex)}
                    />
                    <span style={{ '--swatch': hex } as React.CSSProperties} aria-hidden="true" />
                    <span className="visually-hidden">{t(name)}</span>
                  </label>
                ))}
              </div>
              <label className="custom-color">
                <input
                  name="customColor"
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                />{' '}
                {t('Cor personalizada')}
              </label>
            </fieldset>
          </>
        )}
        {state.kind === 'amount' && (
          <>
            <p>
              {state.habit.name} {t('· Meta de')} {numberText(state.habit.todayEntry?.target ?? state.habit.goal)}{' '}
              {state.habit.todayEntry?.unit ?? state.habit.unit}
            </p>
            <label className="field">
              {t('Total acumulado hoje')}
              <input
                data-initial-focus
                type="number"
                name="amount"
                required
                step="any"
                min=".001"
                max="1000000000"
                defaultValue={state.habit.todayEntry?.target ?? state.habit.goal ?? 1}
              />
            </label>
            <p className="quiet">
              {t('Já registrado:')} {numberText(state.habit.todayEntry?.amount ?? 0)}
              {t('. Informe o total do dia, incluindo o que já fez.')}
            </p>
          </>
        )}
        {state.kind === 'record' && (
          <>
            <p className="quiet">
              {t('Registre um dia em que você fez')} <strong>{state.habit.name}</strong>.
            </p>
            <label className="field">
              {t('Data')}
              <input
                name="date"
                type="date"
                min="1900-01-01"
                max={data.today}
                defaultValue={data.today}
                required
                data-initial-focus
              />
            </label>
            {state.habit.goal && (
              <label className="field">
                {t('Total em')} {state.habit.unit}
                <input
                  name="amount"
                  type="number"
                  step="any"
                  min=".001"
                  max="1000000000"
                  defaultValue={state.habit.goal}
                  required
                />
              </label>
            )}
            <label className="field">
              {t('Nota (opcional)')}
              <textarea name="message" rows={3} maxLength={200} placeholder={t('Algo que você queira lembrar')} />
            </label>
          </>
        )}
        {state.kind === 'archive' && (
          <p>
            “{state.habit.name}
            {t('” sai da tela Hoje. Você pode restaurá-lo em Organizar e continuar consultando seu histórico.')}
          </p>
        )}
        {state.kind === 'remove' && (
          <p>
            {t('O registro de “')}
            {state.habit.name}
            {t('” em')} {humanDate(state.entry.date)} {t('será removido do histórico e da contagem.')}
          </p>
        )}
        {state.kind === 'deleteCategory' && (
          <p>
            “{state.category.name}
            {t('” será excluída. Para excluir, a categoria precisa estar vazia.')}
          </p>
        )}
        {error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        <footer className="editor-actions">
          <button
            type="button"
            className="button"
            disabled={pending}
            data-initial-focus={formFields ? undefined : ''}
            onClick={onClose}
          >
            {t('Cancelar')}
          </button>
          <button type="submit" className={`button ${destructive ? 'danger' : 'primary'}`} disabled={pending}>
            {pending ? t('Salvando…') : confirm}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
