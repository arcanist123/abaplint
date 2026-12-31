import * as Expressions from "../../2_statements/expressions";
import {Position} from "../../../position";
import {VirtualPosition} from "../../../virtual_position";
import {Identifier, StaticArrow} from "../../1_lexer/tokens";
import {ExpressionNode, TokenNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {FieldChain} from "./field_chain";

/** the position and the length in WRITE and ULINE */
export class WriteOffsetLength {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): void {
    const newLine = node.findDirectExpression(Expressions.WriteNewLinePosition);
    if (newLine) {
      FieldChain.runSyntax(this.withoutSlash(newLine), input, ReferenceType.DataReadReference);
    }

    for (const s of node.findDirectExpressions(Expressions.SimpleFieldChain2)) {
      FieldChain.runSyntax(s, input, ReferenceType.DataReadReference);
    }
  }

  /** the slash is part of the token of the first name, the chain is the same without it */
  private static withoutSlash(node: ExpressionNode): ExpressionNode {
    const [first, ...rest] = node.getChildren();
    const start = first.getFirstToken().getStart();
    const position = start instanceof VirtualPosition ? start : new Position(start.getRow(), start.getCol() + 1);
    const name = new Identifier(position, first.getFirstToken().getStr().substring(1));

    let expression = new Expressions.SourceField();
    let dashed: (ExpressionNode | TokenNode)[] = [];
    if (rest[0]?.get() instanceof StaticArrow) {
      expression = new Expressions.ClassName();
    } else if (name.getStr().startsWith("<")) {
      expression = new Expressions.SourceFieldSymbol();
      // "<name-with>" is three tokens
      dashed = name.getStr().endsWith(">") ? [] : rest.splice(0, 2);
    }

    return new ExpressionNode(new Expressions.SimpleFieldChain2()).setChildren([
      new ExpressionNode(expression).setChildren([new TokenNode(name), ...dashed]),
      ...rest,
    ]);
  }
}
