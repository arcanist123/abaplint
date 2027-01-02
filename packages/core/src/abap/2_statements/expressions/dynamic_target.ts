import {seq, optPrio, tok, star, starPrio, altPrio} from "../combi";
import {TargetField, TargetFieldSymbol, FieldOffset, FieldLength, ClassName, ComponentName} from ".";
import {InstanceArrow, StaticArrow, Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {AttributeName} from "./attribute_name";
import {Dereference} from "./dereference";
import {SimpleTarget} from "./simple_target";
import {dynAttr, dynComp} from "./_dynamic_access";

// a target with at least one name in parentheses, "struct-(name)" or "ref->(name)". Nothing static can follow the name,
// and no name directly behind a dash is possible in "ref->*-comp".
// It is a subclass, so it is also found when searching for SimpleTarget
export class DynamicTarget extends SimpleTarget {
  public getRunnable(): IStatementRunnable {
    const dereferenced = seq(Dereference, optPrio(FieldOffset), optPrio(FieldLength));

    return seq(this.staticPart(),
               altPrio(dynComp(), this.firstAttribute()),
               starPrio(altPrio(dynAttr(), dynComp())),
               optPrio(dereferenced));
  }

  // everything in front of the first name in parentheses
  protected staticPart(): IStatementRunnable {
    const attr = seq(tok(InstanceArrow), AttributeName);
    const comp = seq(tok(Dash), ComponentName);
    const clas = seq(ClassName, tok(StaticArrow), AttributeName);

    return seq(altPrio(clas, TargetField, TargetFieldSymbol),
               starPrio(altPrio(attr, comp, seq(Dereference, starPrio(comp), attr))));
  }

  protected firstAttribute(): IStatementRunnable {
    const comp = seq(tok(Dash), ComponentName);
    return seq(optPrio(seq(Dereference, starPrio(comp))), dynAttr());
  }
}

// a DynamicTarget with the name of an attribute or of a component behind a reference at the end, "ref->(name)"
export class DynamicAttributeTarget extends DynamicTarget {
  public getRunnable(): IStatementRunnable {
    const names = seq(altPrio(dynComp(), this.firstAttribute()), star(altPrio(dynAttr(), dynComp())), dynAttr());

    return seq(this.staticPart(), altPrio(names, this.firstAttribute()));
  }
}
