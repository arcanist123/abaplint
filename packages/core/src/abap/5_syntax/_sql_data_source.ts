import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {StructureType, TableType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {Issue} from "../../issue";
import {SyntaxInput} from "./_syntax_input";
import {DataDefinition} from "../../objects";
import {DatabaseTableSource} from "./expressions/database_table";
import {FieldChain} from "./expressions/field_chain";

/** the rows of the common table expressions of WITH by their name in upper case, "+CTE", undefined if a row is not known */
export type CommonTableExpressions = Map<string, StructureType | undefined>;

/** a data source behind FROM or JOIN, name and alias are in upper case */
export type SQLDataSource = {
  name: string,
  alias: string,
  /** a database table or view as it is, without a path to an association */
  isTable: boolean,
  /** the row, undefined if it is not known */
  type: AbstractType | undefined,
};

/** the data sources in the order they are written, without the ones of a subquery in a condition */
export function findDataSources(from: ExpressionNode, input: SyntaxInput, ctes: CommonTableExpressions): SQLDataSource[] {
  return findSourceNodes(from).map(node => ({
    alias: node.findDirectExpression(Expressions.SQLAsName)?.concatTokens().toUpperCase() ?? "",
    ...typeOfSource(node, input, ctes),
  }));
}

function findSourceNodes(node: ExpressionNode): ExpressionNode[] {
  return node.getChildren().flatMap(child => {
    if (!(child instanceof ExpressionNode) || child.get() instanceof Expressions.SQLCond) {
      return [];
    }
    return child.get() instanceof Expressions.SQLFromSource ? [child] : findSourceNodes(child);
  });
}

function typeOfSource(node: ExpressionNode, input: SyntaxInput, ctes: CommonTableExpressions): Omit<SQLDataSource, "alias"> {
  const path = node.findDirectExpression(Expressions.SQLPathForEntity);
  // EXPOSE CLIENT AS adds a column
  const isExtended = node.findDirectExpression(Expressions.SQLExposeClientAs) !== undefined;

  const table = node.findDirectExpression(Expressions.DatabaseTable);
  if (table) {
    const name = table.getFirstToken().getStr().replace(/^\*/, "");
    const source = input.scope.getDDIC().lookupTableOrView2(name);
    const object = path ? followPath(source, path, input) : source;
    const type = isExtended ? undefined : object?.parseType(input.scope.getRegistry());
    return {name: name.toUpperCase(), isTable: path === undefined && isExtended === false, type};
  }

  const cte = node.findDirectExpression(Expressions.WithName);
  if (cte) {
    const name = nameOfCTE(cte);
    return {name, isTable: false, type: path || isExtended ? undefined : ctes.get(name)};
  }

  const chain = node.findDirectExpression(Expressions.FieldChain);
  if (chain) {
    return {name: chain.concatTokens().toUpperCase(), isTable: false, type: typeOfInternalTable(chain, input)};
  }

  // the functions for hierarchies have columns of their own
  return {name: "", isTable: false, type: undefined};
}

/** the target of the last association of a path, undefined if one is not declared in the view it starts from */
function followPath(source: DatabaseTableSource, path: ExpressionNode, input: SyntaxInput): DatabaseTableSource {
  let current = source;
  for (const segment of path.findDirectExpressions(Expressions.SQLPathSegment)) {
    if (!(current instanceof DataDefinition)) {
      return undefined;
    }
    const name = segment.getFirstToken().getStr().replace(/^\\/, "").toUpperCase();
    current.parse();
    const association = current.getParsedData()?.associations.find(a => (a.as ?? a.name).toUpperCase() === name);
    current = association ? input.scope.getDDIC().lookupTableOrView2(association.name) : undefined;
  }
  return current;
}

/** "+CTE", also in front of a list of columns */
export function nameOfCTE(node: ExpressionNode): string {
  return node.getTokens().slice(0, 2).map(t => t.getStr()).join("").toUpperCase();
}

function typeOfInternalTable(chain: ExpressionNode, input: SyntaxInput): AbstractType | undefined {
  // only resolve the type here, errors for the variable are not reported by this lookup
  const issues: Issue[] = [];
  const type = FieldChain.runSyntax(chain, {...input, issues});
  const row = issues.length === 0 && type instanceof TableType ? type.getRowType() : undefined;
  // substructures are not possible as columns, also the name of an included group is a component
  return row instanceof StructureType && row.getComponents().some(c => c.type instanceof StructureType) === false ? row : undefined;
}
