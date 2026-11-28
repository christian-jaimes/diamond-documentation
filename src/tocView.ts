import * as vscode from 'vscode';
import { isMarkdown } from './linkIndex';
import { ParsedHeading, parseNote } from './parser';
import { activeTabUri } from './webviewUtil';

interface Node { heading: ParsedHeading; children: Node[]; }

/** Nest headings by level: an H3 under an H2 under an H1, however the levels skip. */
export function headingTree(headings: ParsedHeading[]): Node[] {
  const roots: Node[] = [];
  const stack: Node[] = [];
  for (const heading of headings) {
    const node: Node = { heading, children: [] };
    while (stack.length && stack[stack.length - 1].heading.level >= heading.level) { stack.pop(); }
    (stack.length ? stack[stack.length - 1].children : roots).push(node);
    stack.push(node);
  }
  return roots;
}

interface LiveTarget { revealWhenOpen(uri: vscode.Uri, line: number): void; }

/** Side bar view "Table of Contents": the headings of the open note; click one to jump there. */
class TocTree implements vscode.TreeDataProvider<Node> {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChange.event;
  uri: vscode.Uri | undefined;
  private roots: Node[] = [];

  refresh() { this._onDidChange.fire(); }

  /** Re-read the headings of the file in the active tab. Returns false when there is nothing to show. */
  async load(): Promise<boolean> {
    const uri = activeTabUri();
    this.uri = uri && isMarkdown(uri) ? uri : undefined;
    if (!this.uri) { this.roots = []; return false; }
    try {
      const doc = await vscode.workspace.openTextDocument(this.uri);
      this.roots = headingTree(parseNote(doc.getText()).headings);
    } catch { this.roots = []; }
    return true;
  }

  getTreeItem(node: Node): vscode.TreeItem {
    const { heading } = node;
    const t = new vscode.TreeItem(heading.text.replace(/[*_`~=]/g, ''), node.children.length ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None);
    t.description = 'H' + heading.level;
    t.tooltip = `${heading.text} (line ${heading.line + 1})`;
    t.iconPath = new vscode.ThemeIcon('symbol-number');
    t.id = `${this.uri?.toString()}#${heading.line}`;
    t.command = { command: 'diamond.revealHeading', title: 'Go to heading', arguments: [this.uri, heading.line] };
    return t;
  }

  getChildren(node?: Node): Node[] { return node ? node.children : this.roots; }
}

export function registerTocView(ctx: vscode.ExtensionContext, live: LiveTarget) {
  const tree = new TocTree();
  const view = vscode.window.createTreeView('diamond.toc', { treeDataProvider: tree });
  const update = async () => {
    const has = await tree.load();
    view.message = has ? (tree.getChildren().length ? undefined : 'This note has no headings yet.') : 'Open a Markdown note to see its table of contents.';
    tree.refresh();
  };
  void update();

  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => { clearTimeout(timer); timer = setTimeout(() => void update(), 300); };

  ctx.subscriptions.push(
    view,
    vscode.window.tabGroups.onDidChangeTabs(later),
    vscode.workspace.onDidChangeTextDocument(e => { if (tree.uri && e.document.uri.toString() === tree.uri.toString()) { later(); } }),
    vscode.commands.registerCommand('diamond.revealHeading', async (uri: vscode.Uri | undefined, line: number) => {
      if (!uri) { return; }
      const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
      // In the live editor: scroll it. Otherwise move the text editor's cursor to the heading.
      if (tab?.input instanceof vscode.TabInputCustom && tab.input.uri.toString() === uri.toString()) {
        live.revealWhenOpen(uri, line);
        return;
      }
      const at = new vscode.Position(line, 0);
      await vscode.window.showTextDocument(uri, { viewColumn: vscode.window.activeTextEditor?.viewColumn, preview: false, selection: new vscode.Range(at, at) });
      vscode.window.activeTextEditor?.revealRange(new vscode.Range(at, at), vscode.TextEditorRevealType.AtTop);
    }),
    { dispose: () => clearTimeout(timer) },
  );
}
