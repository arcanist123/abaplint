import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Dynamic} from "../expressions/dynamic";
import {DatabaseTable} from "../expressions/database_table";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {ReferenceType} from "../_reference";
import {TableAccessType, TableType, UnknownType, VoidType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {checkDatabaseWorkArea} from "../expressions/_check_database_work_area";

export class InsertDatabase implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    const sourceTypes = new Map<ExpressionNode, AbstractType | undefined>();
    for (const s of node.findAllExpressions(Expressions.Source)) {
      sourceTypes.set(s, Source.runSyntax(s, input));
    }
    for (const s of node.findAllExpressions(Expressions.SimpleSource3)) {
      sourceTypes.set(s, Source.runSyntax(s, input));
    }

    for (const d of Dynamic.findOutsideTableExpressions(node)) {
      Dynamic.runSyntax(d, input);
    }

    const dbtab = node.findFirstExpression(Expressions.DatabaseTable);
    if (dbtab !== undefined) {
      const itab = node.getChildren().length === 3 ? this.findInternalTable(dbtab, input) : undefined;
      if (itab !== undefined) {
        this.insertHeaderLine(node, dbtab, itab, input);
        return;
      }

      const dbSource = DatabaseTable.runSyntax(dbtab, input);
      checkDatabaseWorkArea(node, dbSource, sourceTypes, input);
    }

  }

  /** "INSERT name." is the short form for a database table, with "TABLES name", and for an internal table with header line,
   * which looks the same to the parser. An internal table hides a database table of the same name */
  private findInternalTable(name: ExpressionNode, input: SyntaxInput): TypedIdentifier | undefined {
    const found = input.scope.findVariable(name.concatTokens());
    const type = found?.getType();
    if (type instanceof TableType) {
      return found;
    } else if ((type instanceof VoidType || type instanceof UnknownType)
        && found?.getMeta().includes(IdentifierMeta.Tables) === false
        && input.scope.isAnyOO() === false
        && input.scope.getDDIC().lookupTableOrView2(name.concatTokens()) === undefined) {
      // might be an internal table
      return found;
    }
    return undefined;
  }

  /** "INSERT itab." is "INSERT itab INTO itab.", the work area is the header line, and the row is inserted by the index */
  private insertHeaderLine(node: StatementNode, name: ExpressionNode, itab: TypedIdentifier, input: SyntaxInput): void {
    const type = itab.getType();
    let message: string | undefined = undefined;
    if (type instanceof TableType && type.isWithHeader() === false) {
      message = "Table does not have header line";
    } else if (input.scope.isAnyOO()) {
      message = "An explicit work area is necessary in the OO context. Use \"INSERT wa INTO TABLE itab\".";
    } else if (type instanceof TableType && type.getAccessType() === TableAccessType.hashed) {
      message = "Implicit or explicit index operation on hashed table is not possible";
    }
    if (message !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    input.scope.addReference(name.getFirstToken(), itab,
                             [ReferenceType.DataReadReference, ReferenceType.DataWriteReference], input.filename);
  }
}