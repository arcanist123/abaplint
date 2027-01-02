import {INode} from "../nodes/_inode";
import {AbstractType} from "../types/basic/_abstract_type";
import {AnyType, DataType} from "../types/basic";
import {Dash, InstanceArrow, ParenLeft, ParenRight, ParenRightW} from "../1_lexer/tokens";
import * as Expressions from "../2_statements/expressions";

/** a component given by a name in parentheses behind data of the generic type any or data, "<any>-(name)". Whether it is
 * a structure with this component is only known at runtime.
 * The component is generic as well, so nothing static can follow: only further names in parentheses or a dereference.
 * Behind a dereference only an offset and length are possible, in ASSIGN also a last name or another dereference.
 * @param dash the index of the dash in front of the parenthesis */
export function isGenericDynamicComponent(
  context: AbstractType | undefined, children: readonly INode[], dash: number, isAssign = false): boolean {

  if (!(context instanceof AnyType || context instanceof DataType)
      || !(children[dash + 1]?.get() instanceof ParenLeft)) {
    return false;
  }

  const isDereference = (i: number) => children[i]?.get() instanceof Expressions.Dereference;
  let index = dash;
  while (index < children.length) {
    const current = children[index].get();
    const dereferenced = isDereference(index - 1);
    if (dereferenced && (current instanceof Expressions.FieldOffset
        || current instanceof Expressions.FieldLength
        || current instanceof Expressions.TableBody)) {
      return true;
    } else if (dereferenced && isAssign === false) {
      return false;
    } else if (isDereference(index)) {
      index++;
    } else if ((current instanceof Dash || current instanceof InstanceArrow) && children[index + 1]?.get() instanceof ParenLeft) {
      while (index < children.length && !(children[index].get() instanceof ParenRight || children[index].get() instanceof ParenRightW)) {
        index++;
      }
      index++;
      if (dereferenced) {
        return index >= children.length;
      }
    } else {
      return false;
    }
  }
  return true;
}
