package org.teavm.javac;

import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassVisitor;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.Handle;
import org.objectweb.asm.Label;
import org.objectweb.asm.MethodVisitor;
import org.objectweb.asm.Opcodes;

/**
 * Makes compiled classes remember which line they are on, so an exception can say where it happened.
 * Safari does not reveal positions inside WebAssembly programs, so the usual way of TeaVM cannot work on an iPhone.
 * The patched java.lang.Throwable copies these two fields when an exception is created.
 */
final class LineTracker extends ClassVisitor {
    private static final String OWNER = "java/lang/Throwable";
    private String className;
    private String file = "Main.java";

    private LineTracker(ClassVisitor cv) {
        super(Opcodes.ASM9, cv);
    }

    static byte[] apply(byte[] data) {
        var reader = new ClassReader(data);
        var writer = new ClassWriter(0) {
            @Override
            protected String getCommonSuperClass(String first, String second) {
                return "java/lang/Object";      // only used when frames are computed, which never happens here
            }
        };
        reader.accept(new LineTracker(writer), 0);
        return writer.toByteArray();
    }

    @Override
    public void visit(int version, int access, String name, String signature, String superName, String[] interfaces) {
        className = name.replace('/', '.');
        super.visit(version, access, name, signature, superName, interfaces);
    }

    @Override
    public void visitSource(String source, String debug) {
        if (source != null) {
            file = source;
        }
        super.visitSource(source, debug);
    }

    @Override
    public MethodVisitor visitMethod(int access, String name, String desc, String signature, String[] exceptions) {
        return new Tracker(super.visitMethod(access, name, desc, signature, exceptions), className + "." + name + "(" + file);
    }

    private static final class Tracker extends MethodVisitor {
        private final String where;
        private int line;
        private boolean tellWhere = true;
        private boolean tellLine;

        Tracker(MethodVisitor mv, String where) {
            super(Opcodes.ASM9, mv);
            this.where = where;
        }

        @Override
        public void visitLineNumber(int number, Label start) {
            super.visitLineNumber(number, start);
            line = number;
            tellLine = true;
        }

        // Waits for the next real instruction, because stack map frames must come right after their label.
        private void tell() {
            if (line == 0 || !tellLine) {
                return;
            }
            tellLine = false;
            if (tellWhere) {
                tellWhere = false;
                super.visitLdcInsn(where);
                super.visitFieldInsn(Opcodes.PUTSTATIC, OWNER, "codeWhere", "Ljava/lang/String;");
            }
            if (line <= Short.MAX_VALUE) {
                super.visitIntInsn(Opcodes.SIPUSH, line);
            } else {
                super.visitLdcInsn(line);
            }
            super.visitFieldInsn(Opcodes.PUTSTATIC, OWNER, "codeLine", "I");
        }

        // The called method has moved the marker. Put it back before the next instruction.
        private void afterCall() {
            tellWhere = true;
            tellLine = true;
        }

        @Override
        public void visitMethodInsn(int opcode, String owner, String name, String desc, boolean isInterface) {
            tell();
            super.visitMethodInsn(opcode, owner, name, desc, isInterface);
            afterCall();
        }

        @Override
        public void visitInvokeDynamicInsn(String name, String desc, Handle bootstrap, Object... args) {
            tell();
            super.visitInvokeDynamicInsn(name, desc, bootstrap, args);
        }

        @Override
        public void visitInsn(int opcode) {
            tell();
            super.visitInsn(opcode);
        }

        @Override
        public void visitIntInsn(int opcode, int operand) {
            tell();
            super.visitIntInsn(opcode, operand);
        }

        @Override
        public void visitVarInsn(int opcode, int index) {
            tell();
            super.visitVarInsn(opcode, index);
        }

        @Override
        public void visitTypeInsn(int opcode, String type) {
            tell();
            super.visitTypeInsn(opcode, type);
        }

        @Override
        public void visitFieldInsn(int opcode, String owner, String name, String desc) {
            tell();
            super.visitFieldInsn(opcode, owner, name, desc);
        }

        @Override
        public void visitJumpInsn(int opcode, Label label) {
            tell();
            super.visitJumpInsn(opcode, label);
        }

        @Override
        public void visitLdcInsn(Object value) {
            tell();
            super.visitLdcInsn(value);
        }

        @Override
        public void visitIincInsn(int index, int increment) {
            tell();
            super.visitIincInsn(index, increment);
        }

        @Override
        public void visitTableSwitchInsn(int min, int max, Label other, Label... labels) {
            tell();
            super.visitTableSwitchInsn(min, max, other, labels);
        }

        @Override
        public void visitLookupSwitchInsn(Label other, int[] keys, Label[] labels) {
            tell();
            super.visitLookupSwitchInsn(other, keys, labels);
        }

        @Override
        public void visitMultiANewArrayInsn(String desc, int dimensions) {
            tell();
            super.visitMultiANewArrayInsn(desc, dimensions);
        }

        @Override
        public void visitMaxs(int stack, int locals) {
            super.visitMaxs(stack + 1, locals);
        }
    }
}
