import mongoose from 'mongoose';

const attributeSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: ['text', 'number', 'select', 'boolean'], default: 'text' },
    unit: String,
    options: [String],
    filterable: { type: Boolean, default: false },
  },
  { _id: false },
);

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    level: { type: Number, default: 0, min: 0, max: 3 },
    sortOrder: { type: Number, default: 0 },
    icon: String, // lucide icon name, resolved on the client
    image: String,
    description: { type: String, maxlength: 2000 },
    attributes: [attributeSchema],
    showInNav: { type: Boolean, default: true },
    showcase: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    seo: { title: String, description: String },
  },
  { timestamps: true },
);

// Slugs are unique within a parent scope.
categorySchema.index({ parentId: 1, slug: 1 }, { unique: true });
categorySchema.index({ slug: 1 });
categorySchema.index({ isActive: 1, level: 1, sortOrder: 1 });

export const Category = mongoose.model('Category', categorySchema);
