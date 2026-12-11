import mongoose from 'mongoose';

const brandSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerProfile' },
    logo: String,
    description: { type: String, maxlength: 2000 },
    segments: [String],
    accent: { type: String, default: '#06276F' },
    isFeatured: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'hidden'], default: 'active' },
  },
  { timestamps: true },
);

export const Brand = mongoose.model('Brand', brandSchema);
